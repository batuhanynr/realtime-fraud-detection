# Real-time Fraud Detection

A portfolio project that accepts synthetic payment events, evaluates them asynchronously, and streams flagged transactions to a dashboard. I built the ingestion API, Kafka worker, React dashboard, and MCP adapter.

## Run the demo

Requires Docker with Compose and curl.

```sh
docker compose up -d --build
curl --fail http://localhost:8000/health
./scripts/manual-input.sh demo-user 25.00 Istanbul
```

Wait for the health endpoint to respond before sending a payment.

| Interface | Local address |
| --- | --- |
| React dashboard | <http://localhost:3000> |
| Interactive API docs | <http://localhost:8000/docs> |
| MCP over Streamable HTTP | <http://localhost:8001/mcp> |

For more sample traffic, install `httpx` in a Python environment and run `./scripts/auto-test.sh --duration=30 --rate=2 --anomaly-chance=30`. The script generates synthetic transactions, including bursts and changes in amount or location.

`docker compose down` stops the containers and keeps their data. `./scripts/reset.sh` deletes this Compose project's volumes before rebuilding.

## How it works

```mermaid
flowchart LR
    Client --> API[FastAPI]
    API --> DB[(PostgreSQL)]
    API --> Events[Kafka: transactions]
    Events --> Worker[Rule worker]
    Worker --> Redis[(Redis)]
    Worker --> DB
    Worker --> Alerts[Kafka: fraud alerts]
    Alerts --> API
    API -->|REST and SSE| UI[React dashboard]
    MCP[FastMCP adapter] -->|REST queries| API
```

1. The API saves the payment in PostgreSQL and publishes an event to Kafka.
2. The worker uses a per-user Redis lock while evaluating frequency, amount, and location. It flags a payment when at least two rules match. The lock prevents concurrent updates for the same user. Across partitions, evaluation order can still differ from ingestion order.
3. The API streams new transactions and alerts to the dashboard over Server-Sent Events. The MCP adapter queries the API through `get_recent_frauds` and `check_user_status`.

## Repository layout

| Path | Role |
| --- | --- |
| `services/api` | Payment ingestion, queries, SSE and Alembic migrations |
| `services/worker` | Kafka consumer, fraud rules and Redis state |
| `services/mcp-server` | Read-only MCP tools backed by the REST API |
| `frontend` | React, TypeScript and Recharts dashboard |
| `scripts` | Synthetic input, load tests and local reset |

## Demo limits

Docker publishes the ports on `127.0.0.1` for local use. The API and MCP have no authentication, and the database uses local development credentials. Run with synthetic data and keep the services local.

The initial `approved` status precedes asynchronous review. A later fraud event can change it to `suspicious`. The database write and Kafka publish are separate operations, so a successful API response alone does not guarantee that the worker received the payment.
