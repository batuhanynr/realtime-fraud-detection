# Fraud Detection Platform

A real-time e-commerce fraud detection platform built on a microservice architecture. Transactions flow through an asynchronous pipeline (API → Kafka → Worker), are scored against three behavioral rules, and surfaced to a live dashboard via Server-Sent Events. Fraud data is also exposed to AI agents through a Model Context Protocol (MCP) server.

---

## Table of Contents

1. [Scope](#scope)
2. [System Architecture](#system-architecture)
3. [Technology Choices and Rationale](#technology-choices-and-rationale)
4. [Repository Layout](#repository-layout)
5. [Installation](#installation)
6. [Containerization](#containerization)
7. [Usage Guide](#usage-guide)
8. [REST API Reference](#rest-api-reference)
9. [MCP Server](#mcp-server)
10. [Scripts](#scripts)
11. [Troubleshooting](#troubleshooting)

---

## Scope

The platform ingests transaction events, evaluates them against velocity, amount, and location rules, and flags a transaction as **suspicious** when at least **2 of 3** rules are violated. It provides:

- A REST API for transaction ingestion and historical queries
- An asynchronous Worker that performs fraud detection without blocking the API response
- A real-time React dashboard (live feed, alert panel, charts, per-user drill-down)
- An MCP server that exposes fraud data as tools for AI agents
- Test scripts for manual data entry and load generation with anomaly scenarios

---

## System Architecture

```
                                      ┌─────────────────────────────┐
                                      │         Frontend (React)    │
                                      │  Live feed · Alerts · Charts│
                                      └──────────────▲──────────────┘
                                              SSE  /│ REST
                                                    │
┌──────────────┐    HTTP    ┌──────────────────────────────────┐    Kafka:transactions    ┌─────────────────────────┐
│  Scripts /   │──────────▶ │            API (FastAPI)         │ ────────────────────────▶│   Worker × N            │
│  Clients     │            │  - POST /transactions            │                          │  - Redis Lock per user  │
└──────────────┘            │  - GET  /frauds                  │                          │  - Velocity / Amount /  │
                            │  - GET  /users/{id}/transactions │                          │    Location rules       │
                            │  - SSE  /stream/{transactions,   │                          │  - Mark suspicious      │
                            │           frauds}                │                          └────────────┬────────────┘
                            └────────────┬─────────────────────┘                                       │
                                         │  Kafka:fraud_alerts ◀──────────────────────────────────────┘
                                         │
                                         ▼
                             ┌─────────────────────┐         ┌─────────────────────┐         ┌──────────────────────┐
                             │     PostgreSQL      │         │       Redis         │         │  MCP Server          │
                             │  Transactions /     │         │  Velocity list /    │         │  (FastMCP, HTTP)     │
                             │  FraudEvents        │         │  Last location /    │         │  Proxies to API      │
                             └─────────────────────┘         │  24h avg cache /    │         └──────────────────────┘
                                                             │  Distributed locks  │
                                                             └─────────────────────┘
```

The API persists each transaction, returns `approved` immediately, and publishes the event to Kafka. The Worker consumes the event, evaluates the rules, and updates the row to `suspicious` if at least 2 rules fire. A second Kafka topic (`fraud_alerts`) carries detection results back to the API, which fans them out to connected SSE clients.

---

## Technology Choices and Rationale

### Architecture — Microservices

API, Worker, and MCP Server deploy and scale independently. When throughput rises, only the Worker pool grows; the API and MCP server are unaffected. Each service has a single responsibility and a separate Docker image.

### Backend — Python 3.12 + FastAPI

Native `async/await` matches the I/O-bound nature of the workload (DB, Redis, Kafka). FastAPI ships with built-in SSE support and Pydantic-driven validation, which keeps the code small.

### Message Queue — Apache Kafka

Kafka serves three purposes mandated by the brief: buffering raw transaction events, distributing fraud alerts back to the API, and decoupling services so each can scale and restart independently.

**Multi-topic layout.** `transactions` and `fraud_alerts` are separate topics. Raw input and detection results never share a channel, which keeps consumer offsets and retention policies clean.

**Partition strategy — round-robin, not `user_id`-keyed.** Keying by `user_id` would pin all of a heavy user's transactions to one partition and create a hot partition. Round-robin spreads load evenly. The trade-off — losing per-user ordering — is handled below.

**Worker concurrency.** A consumer group with N workers drains N partitions in parallel. Horizontal scaling is just `docker compose up --scale worker=3`. **Note:** By default, topics might have only 1 partition. To effectively scale to 3 workers, you must first increase the Kafka topic partitions to at least 3, otherwise the extra workers will sit idle.

### Race Condition Handling — Redis Distributed Lock

Round-robin distribution means two transactions for the same user can land on different workers and both read or write the same Redis state. The Worker takes a per-user Redis lock (`lock:user:{user_id}`) before mutating that user's velocity list, last-location, or 24h-average cache. This is the same Mutex pattern from operating systems, lifted into a distributed setting. A TTL on the lock prevents abandoned locks if a worker dies, and Python's `async with` block ensures release on every code path.

### Out-of-order Handling — Timestamp-driven evaluation

Kafka guarantees order only inside a partition. Round-robin distribution can deliver messages out of wall-clock order. Rules therefore use the `created_at` field stamped by the API at ingestion time, not the consumer's processing time. Reordering within a few seconds does not produce false positives.

### Database — PostgreSQL + Alembic

Transactions and fraud events are relational and benefit from ACID guarantees. Alembic provides versioned schema migrations and auto-generated diffs against SQLAlchemy models. Migrations run from the API container's entrypoint before the app starts.

### Cache — Redis with `LPUSH` / `LTRIM` for velocity

For the velocity rule, the Worker keeps a per-user list of recent ISO timestamps (`LPUSH` push, `LTRIM 0 9` cap). Counting timestamps within the last minute is then an in-memory walk over at most 10 strings. A Sorted Set was considered but rejected — it adds scoring overhead and Lua scripting for trimming, which is unnecessary for a fixed-size sliding window. Last location and 24h-average are plain string keys with TTL.

### MCP Server — FastMCP + Streamable HTTP

`FastMCP` removes JSON-RPC boilerplate; `@mcp.tool` infers the input schema from Python type hints. The server is a thin proxy in front of the REST API — it never connects directly to PostgreSQL. This keeps the database schema isolated from the MCP layer, avoids duplicated query logic, and matches the microservice boundary. Transport is `streamable-http` so any MCP-compatible client (Claude Desktop, MCP Inspector, custom agents) can connect over HTTP.

### Realtime — Server-Sent Events

The dashboard only needs server → client push (new transactions, new fraud alerts). SSE is one-directional, runs over plain HTTP, and reconnects automatically in the browser. WebSocket would add bidirectional complexity the UI does not use — REST already covers the client → server direction.

### Frontend — React + TypeScript + Recharts

TypeScript catches shape mismatches against API responses at compile time. Recharts integrates as React components. **State management uses the Context API** for the SSE live feed (transaction list, connection status). KPI cards and the fraud alert panel poll dedicated REST endpoints (`/stats/summary`, `/frauds`, `/stats/timeseries`) every 5 seconds so counts remain accurate even when SSE event throughput is too high for the browser to keep up. The time-series chart polls independently and manages its own local state.

### Orchestration — Docker + Docker Compose

Every component runs as a container. The whole system starts with one command.

---

## Repository Layout

```
fraud-detect/
├── docker-compose.yml          # Orchestrates all 8 services
├── frontend/                   # React + Vite + Tailwind dashboard
├── services/
│   ├── api/                    # FastAPI ingestion + query + SSE
│   ├── worker/                 # Kafka consumer, fraud rules
│   └── mcp-server/             # FastMCP HTTP server (API proxy)
├── scripts/
│   ├── manual-input.sh         # Single transaction sender
│   ├── auto-test.sh            # Load + anomaly generator
│   └── reset.sh                # Full volume reset
└── PROJECT_INFO.md             # Original case-study brief
```

---

## Installation

### Prerequisites

- **Docker** and **Docker Compose v2** (`docker compose`, not `docker-compose`)
- **Python 3** on host (only for the test scripts)
- 4 GB RAM and ~2 GB free disk space

### Bring the system up

```bash
git clone <repo-url>
cd fraud-detect
docker compose up -d --build
```

First boot takes about 60 seconds while Kafka, Zookeeper, and the API entrypoint (which runs `alembic upgrade head`) finish initializing. Verify with:

```bash
docker compose ps
curl http://localhost:8000/health        # → {"status":"ok"}
```

### Service URLs

| Service     | URL                                         |
|-------------|---------------------------------------------|
| Frontend    | http://localhost:3000                       |
| REST API    | http://localhost:8000  (docs: `/docs`)      |
| MCP Server  | http://localhost:8001/mcp                   |
| Postgres    | localhost:5432  (`postgres` / `postgres`)   |
| Redis       | localhost:6379                              |
| Kafka       | localhost:9092                              |

---

## Containerization

### Service inventory

| Container     | Image / build context              | Port host:container |
|---------------|------------------------------------|---------------------|
| `postgres`    | `postgres:16-alpine`               | 5432:5432           |
| `redis`       | `redis:7-alpine`                   | 6379:6379           |
| `zookeeper`   | `confluentinc/cp-zookeeper:7.7.0`  | —                   |
| `kafka`       | `confluentinc/cp-kafka:7.7.0`      | 9092:9092           |
| `api`         | `./services/api`                   | 8000:8000           |
| `worker`      | `./services/worker`                | —                   |
| `mcp-server`  | `./services/mcp-server`            | 8001:8001           |
| `frontend`    | `./frontend` (nginx-served build)  | 3000:80             |

### Volumes — persistence by design

The compose file declares five named volumes:

```
postgres_data     # Transactions and fraud events
redis_data        # Velocity lists, last-location, 24h-average cache
zookeeper_data    # Zookeeper data dir
zookeeper_log     # Zookeeper transaction log
kafka_data        # Kafka log segments and metadata
```

`docker compose down` keeps these volumes intact. This mirrors production behavior — restarts must not destroy data — and protects against accidental data loss during day-to-day work.

> **Why a dedicated reset script exists.** Wiping `kafka_data` while leaving `zookeeper_data` (or vice versa) creates a Kafka cluster-ID mismatch and Kafka refuses to start. To wipe state safely, both volumes must be removed together. `scripts/reset.sh` runs `docker compose down -v` and rebuilds — the only correct way to fully reset the dev environment.

### Common Docker commands

```bash
# Bring everything up
docker compose up -d --build

# Tail logs from one service
docker compose logs -f worker

# Restart one service after a code change
docker compose up -d --build worker

# Scale workers horizontally
# Note: Increase topic partitions first so extra workers don't sit idle
docker compose exec kafka kafka-topics --alter --bootstrap-server localhost:9092 --topic transactions --partitions 3
docker compose up -d --scale worker=3

# Stop containers but keep volumes
docker compose down

# Full reset (drop containers AND volumes)
./scripts/reset.sh
```

---

## Usage Guide

### 1. Open the dashboard

Visit http://localhost:3000. The dashboard shows a live transaction feed (color-coded by status), a fraud alert panel that pops new alerts in real time, a time-series chart of fraud rate, and a per-user drill-down view.

### 2. Send a single transaction

```bash
./scripts/manual-input.sh user_001 250.00 Istanbul
```

### 3. Run a load + anomaly test

```bash
./scripts/auto-test.sh --duration=120 --rate=5 --anomaly-chance=30
```

This sends 5 requests per second for 2 minutes, with a 30% chance per request of injecting an anomaly scenario.

### 4. Inspect results

```bash
curl http://localhost:8000/frauds | python3 -m json.tool
curl http://localhost:8000/users/user_001/transactions | python3 -m json.tool
```

---

## REST API Reference

Base URL: `http://localhost:8000`. Interactive Swagger UI at `/docs`, ReDoc at `/redoc`.

### `POST /transactions`

Ingest a new transaction. Returns 201 immediately; fraud evaluation happens asynchronously.

Request:
```json
{ "user_id": "user_001", "amount": 250.00, "location": "Istanbul" }
```

Response (`201 Created`):
```json
{
  "id": 42,
  "user_id": "user_001",
  "amount": 250.0,
  "location": "Istanbul",
  "status": "approved",
  "created_at": "2026-05-03T10:15:30.000Z"
}
```

The `status` field starts as `approved`. The Worker may later change it to `suspicious` after rule evaluation.

### `GET /users/{user_id}`

Checks whether a user exists (has at least one transaction). Returns `404` if not found.

```json
{ "user_id": "user_001" }
```

### `GET /users/{user_id}/transactions`

Returns all transactions for a user, newest first.

### `GET /frauds`

Returns fraud events, optionally filtered by ISO 8601 time range and capped by `limit` (default 100, max 1000):

```
GET /frauds?start_time=2026-05-03T00:00:00Z&end_time=2026-05-03T23:59:59Z&limit=50
```

Each record includes the originating `user_id` (joined from the transactions table) and indicates which rules fired:
```json
{
  "id": 7,
  "transaction_id": 123,
  "user_id": "user_001",
  "velocity_violation": true,
  "amount_violation": true,
  "location_violation": false,
  "detected_at": "2026-05-03T10:16:01.123Z"
}
```

### `GET /stats/summary`

Returns aggregate counts computed directly from the database. Suitable for polling KPI cards.

```json
{
  "total_transactions": 4821,
  "suspicious_transactions": 312,
  "fraud_rate": 6.5,
  "risky_users": 47
}
```

### `GET /stats/timeseries`

Returns per-bucket transaction counts for the chart. Query parameters:

| Parameter    | Default | Description                         |
|--------------|---------|-------------------------------------|
| `buckets`    | 12      | Number of time buckets (1–100)      |
| `bucket_sec` | 5       | Duration of each bucket in seconds  |

The window is `buckets × bucket_sec` seconds ending at the current server time. Bucket boundaries are computed server-side.

```json
[
  { "bucket_start": "2026-05-03T10:15:00+00:00", "total": 18, "suspicious": 3 },
  { "bucket_start": "2026-05-03T10:15:05+00:00", "total": 22, "suspicious": 7 }
]
```

### `GET /stream/transactions` (SSE)

Server-Sent Events stream of every newly created transaction. Event name: `transaction`.

### `GET /stream/frauds` (SSE)

Server-Sent Events stream of fraud detections published by the Worker. Event name: `fraud`.

### Fraud rules

A transaction becomes `suspicious` when at least 2 of 3 rules are violated:

1. **Velocity** — more than 5 transactions from the same user in the last 1 minute.
2. **Amount** — current amount > 3 × the user's 24-hour average.
3. **Location** — last and current location differ AND the gap is < 5 minutes.

---

## MCP Server

URL: `http://localhost:8001/mcp` · Transport: `streamable-http` · Framework: FastMCP.

The MCP server is a thin proxy in front of the REST API. It exposes fraud data as tools so any MCP-compatible AI agent can query the platform using natural language.

### Exposed Tools

| Tool                  | Arguments                                        | Returns                                                                 |
|-----------------------|--------------------------------------------------|-------------------------------------------------------------------------|
| `get_recent_frauds`   | `start_time?: ISO 8601`, `end_time?: ISO 8601`   | Array of fraud events (same shape as `GET /frauds`).                    |
| `check_user_status`   | `user_id: string`                                | `{user_id, total_transactions, suspicious_transactions, risk_level, recent_transactions[]}` |

`risk_level` is computed from the suspicious-to-total ratio: `≥0.5 → high`, `≥0.2 → medium`, otherwise `low`.

---

### Test with MCP Inspector

The quickest way to verify the server without any client configuration:

```bash
npx @modelcontextprotocol/inspector
```

In the Inspector UI:
- **Transport type:** `Streamable HTTP`
- **URL:** `http://localhost:8001/mcp`
- Click **Connect** → **List Tools** → call either tool.

---

### Connect from an AI Agent

#### Claude Code

Claude Code reads MCP server configs from `.claude.json` (project-level) or the global user config.

**Via CLI (recommended):**
```bash
claude mcp add --transport http fraud-detect http://localhost:8001/mcp
```

**Via config file:**

Config file location:
- **macOS / Linux:** `~/.claude.json`
- **Windows:** `%USERPROFILE%\.claude.json`

```json
{
  "mcpServers": {
    "fraud-detect": {
      "type": "http",
      "url": "http://localhost:8001/mcp"
    }
  }
}
```

Verify the connection inside a Claude Code session:
```
/mcp
```

You can then query the tools in natural language:
> "Check the fraud status for user_001"
> "List all fraud events from the last hour"

---

#### Gemini CLI

Gemini CLI reads MCP config from `~/.gemini/settings.json` (global) or `.gemini/settings.json` in the project root (project-level).

Config file location:
- **macOS / Linux:** `~/.gemini/settings.json`
- **Windows:** `%USERPROFILE%\.gemini\settings.json`

```json
{
  "mcpServers": {
    "fraud-detect": {
      "httpUrl": "http://localhost:8001/mcp"
    }
  }
}
```

> **Note:** Do not use underscores in server names — use `fraud-detect`, not `fraud_detect`. The Gemini CLI policy parser splits on underscores and may misroute tool calls.

Restart Gemini CLI after saving the config. Verify with `/mcp` inside the session.

---

#### OpenCode

OpenCode reads MCP config from `opencode.json` in the project root (project-level) or `~/.config/opencode/opencode.json` (global).

Config file location:
- **macOS / Linux (global):** `~/.config/opencode/opencode.json`
- **Project-level:** `./opencode.json` in your project root

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "fraud-detect": {
      "type": "remote",
      "url": "http://localhost:8001/mcp",
      "enabled": true
    }
  }
}
```

OpenCode automatically handles the connection. You can reference the server by name in your prompts:
> "use the fraud-detect tool to check user_001's risk level"

To verify connection status:
```bash
opencode mcp list
```

---

### Programmatic client (Python)

```python
from fastmcp import Client

async with Client("http://localhost:8001/mcp") as c:
    tools = await c.list_tools()
    result = await c.call_tool("check_user_status", {"user_id": "user_001"})
    print(result)
```

---

## Scripts

All scripts live in `scripts/`. Make them executable once after cloning:

```bash
chmod +x scripts/*.sh
```

On Windows, use WSL or Git Bash — `cmd.exe` and PowerShell are not supported.

### `manual-input.sh`

Send a single transaction through the REST API.

```
./scripts/manual-input.sh <user_id> <amount> <location>

  user_id    User identifier (e.g. user_001)
  amount     Transaction amount (e.g. 250.00)
  location   Transaction location (e.g. Istanbul)

Environment:
  API_URL    API base URL (default: http://localhost:8000)
```

### `auto-test.sh`

Generates load and injects anomaly scenarios. Requires `httpx` on the host: `pip install httpx`.

```
./scripts/auto-test.sh [--duration=<seconds>] [--rate=<rps>] [--anomaly-chance=<percent>]

  --duration         How long to run, in seconds      (default: 60)
  --rate             Requests per second              (default: 2)
  --anomaly-chance   Probability of an anomaly burst  (default: 20)
```

Anomaly scenarios chosen at random when an anomaly fires:

| Scenario          | What it does                                      | Rule(s) triggered          |
|-------------------|---------------------------------------------------|----------------------------|
| `velocity_burst`  | 7 rapid transactions from one user                | Velocity                   |
| `high_amount`     | One transaction with amount 10–100× normal range  | Amount                     |
| `location_jump`   | Same user, two distant cities ~50 ms apart        | Location                   |
| `combined`        | 7 high-amount transactions from one user          | Velocity + Amount          |

A live counter prints every 10 requests; a summary of successes, failures, and per-scenario counts prints at the end.

### `reset.sh`

```
./scripts/reset.sh
```

Runs `docker compose down -v` (containers and volumes) and rebuilds. Use this for a clean slate.

---

## Troubleshooting

### Kafka fails to start with "InconsistentClusterIdException"

Cause: `kafka_data` and `zookeeper_data` volumes are out of sync. Fix:

```bash
./scripts/reset.sh
```

### `docker compose up` fails with port already in use

One of `3000`, `5432`, `6379`, `8000`, `8001`, `9092` is occupied on the host. Stop the local process or edit the `ports:` mapping in `docker-compose.yml`.

### `auto-test.sh` says "Missing dependency: httpx"

```bash
pip install httpx
```

### Frontend shows "no data" but API is healthy

- Hard-refresh the browser to re-establish the SSE connection.
- Confirm the API streams: `curl -N http://localhost:8000/stream/transactions` should hold the connection open.
- Check `docker compose logs -f api` for SSE-related errors.

### Worker logs show locks but no fraud events

The rules require 2 of 3 violations. A single high-amount transaction or a single velocity burst will not flip status. Use `auto-test.sh --anomaly-chance=100` and look for `combined` or `location_jump`-followed-by-`velocity_burst` patterns.

### Seeing `"status":"approved"` for an obviously bad transaction

Fraud detection is asynchronous. The API returns `approved` immediately and the Worker updates the status a moment later. Re-fetch the transaction or watch the SSE fraud stream — the row will flip to `suspicious` within a second under normal load.
