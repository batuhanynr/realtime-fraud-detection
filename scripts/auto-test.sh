#!/usr/bin/env bash
# Delegates to embedded Python — no extra files needed.
exec python3 - "$@" <<'PYTHON'
"""
auto-test.sh — Fraud Detection Auto Test Script

Usage:
  ./auto-test.sh [--duration=<seconds>] [--rate=<rps>] [--anomaly-chance=<%>]

Options:
  --duration      How long to run in seconds      (default: 60)
  --rate          Requests per second              (default: 2)
  --anomaly-chance Probability of anomaly scenario (default: 20)

Environment:
  API_URL         API base URL (default: http://localhost:8000)

Anomaly scenarios triggered randomly based on --anomaly-chance:
  velocity_burst  — 7 transactions from same user in rapid succession  (velocity rule)
  high_amount     — transaction amount 10-100x normal range            (amount rule)
  location_jump   — same user sends from 2 different cities quickly    (location rule)
  combined        — velocity + high amount together                    (2 rules at once)
"""

import asyncio
import sys
import random
import time
import argparse
import os

try:
    import httpx
except ImportError:
    print("Missing dependency: httpx")
    print("Install with: pip install httpx")
    sys.exit(1)

API_URL = os.environ.get("API_URL", "http://localhost:8000")

USERS     = [f"user_{i:03d}" for i in range(1, 21)]
LOCATIONS = [
    "Istanbul", "Ankara", "Izmir", "Antalya",
    "Bursa",    "Adana",  "Konya", "Gaziantep",
]
NORMAL_AMOUNT_MIN = 10.0
NORMAL_AMOUNT_MAX = 500.0

stats = {
    "total":              0,
    "success":            0,
    "failed":             0,
    "anomalies_sent":     0,
    "anomaly_velocity":   0,
    "anomaly_amount":     0,
    "anomaly_location":   0,
    "anomaly_combined":   0,
}


def normal_amount() -> float:
    return round(random.uniform(NORMAL_AMOUNT_MIN, NORMAL_AMOUNT_MAX), 2)


async def send_tx(client: httpx.AsyncClient, user_id: str, amount: float, location: str):
    payload = {"user_id": user_id, "amount": amount, "location": location}
    stats["total"] += 1
    try:
        r = await client.post(f"{API_URL}/transactions", json=payload, timeout=10.0)
        if r.status_code in (200, 201):
            stats["success"] += 1
            return r.json()
        else:
            stats["failed"] += 1
    except Exception:
        stats["failed"] += 1
    return None


# --- Anomaly scenario helpers ---

async def scenario_velocity_burst(client: httpx.AsyncClient):
    """7 rapid transactions from same user — triggers velocity rule (>5 in 1 min)."""
    user     = random.choice(USERS)
    location = random.choice(LOCATIONS)
    amount   = normal_amount()
    tasks    = [send_tx(client, user, amount, location) for _ in range(7)]
    await asyncio.gather(*tasks)
    stats["anomaly_velocity"] += 1
    stats["anomalies_sent"]   += 1
    print(f"  [ANOMALY:velocity ] 7 txs → {user} @ {location}")


async def scenario_high_amount(client: httpx.AsyncClient):
    """Very high amount — triggers amount rule (>3x 24h average)."""
    user     = random.choice(USERS)
    location = random.choice(LOCATIONS)
    amount   = round(random.uniform(5_000, 50_000), 2)
    await send_tx(client, user, amount, location)
    stats["anomaly_amount"] += 1
    stats["anomalies_sent"] += 1
    print(f"  [ANOMALY:amount   ] {amount:.2f} TL → {user} @ {location}")


async def scenario_location_jump(client: httpx.AsyncClient):
    """Same user from two distant cities back-to-back — triggers location rule."""
    user        = random.choice(USERS)
    loc1, loc2  = random.sample(LOCATIONS, 2)
    amount      = normal_amount()
    await send_tx(client, user, amount, loc1)
    await asyncio.sleep(0.05)
    await send_tx(client, user, amount, loc2)
    stats["anomaly_location"] += 1
    stats["anomalies_sent"]   += 1
    print(f"  [ANOMALY:location ] {user}: {loc1} → {loc2} in 50ms")


async def scenario_combined(client: httpx.AsyncClient):
    """Velocity burst + high amounts — triggers both velocity and amount rules."""
    user     = random.choice(USERS)
    location = random.choice(LOCATIONS)
    amount   = round(random.uniform(5_000, 50_000), 2)
    tasks    = [send_tx(client, user, amount, location) for _ in range(7)]
    await asyncio.gather(*tasks)
    stats["anomaly_combined"] += 1
    stats["anomalies_sent"]   += 1
    print(f"  [ANOMALY:combined ] 7 high-amount txs → {user} ({amount:.2f} TL)")


ANOMALY_SCENARIOS = [
    scenario_velocity_burst,
    scenario_high_amount,
    scenario_location_jump,
    scenario_combined,
]


async def run(duration: int, rate: float, anomaly_chance: float):
    interval = 1.0 / rate
    end_time = time.time() + duration

    print("=" * 60)
    print("  Fraud Detection — Auto Test Script")
    print("=" * 60)
    print(f"  API URL        : {API_URL}")
    print(f"  Duration       : {duration}s")
    print(f"  Rate           : {rate} req/s")
    print(f"  Anomaly chance : {anomaly_chance}%")
    print(f"  Users pool     : {len(USERS)}")
    print(f"  Locations pool : {len(LOCATIONS)}")
    print("=" * 60)

    async with httpx.AsyncClient() as client:
        try:
            r = await client.get(f"{API_URL}/health", timeout=5.0)
            if r.status_code != 200:
                print(f"\nAPI unhealthy (HTTP {r.status_code}). Is docker-compose up?")
                sys.exit(1)
            print(f"\nAPI healthy. Starting in 1s...\n")
        except Exception as e:
            print(f"\nCannot reach API at {API_URL}. Is docker-compose up?")
            print(f"  Error: {e}")
            sys.exit(1)

        await asyncio.sleep(1)
        report_at = stats["total"] + 10

        while time.time() < end_time:
            tick_start = time.time()

            if random.random() < (anomaly_chance / 100):
                await random.choice(ANOMALY_SCENARIOS)(client)
            else:
                user     = random.choice(USERS)
                location = random.choice(LOCATIONS)
                amount   = normal_amount()
                await send_tx(client, user, amount, location)

            if stats["total"] >= report_at:
                report_at = stats["total"] + 10
                ok_rate = stats["success"] / stats["total"] * 100 if stats["total"] else 0
                remaining = max(0, int(end_time - time.time()))
                print(
                    f"  [{remaining:>3}s left] "
                    f"sent={stats['total']:>5} "
                    f"ok={stats['success']:>5} ({ok_rate:.0f}%) "
                    f"fail={stats['failed']:>3} "
                    f"anomalies={stats['anomalies_sent']:>3}"
                )

            elapsed    = time.time() - tick_start
            sleep_time = max(0.0, interval - elapsed)
            if sleep_time:
                await asyncio.sleep(sleep_time)

    total = stats["total"] or 1
    print("\n" + "=" * 60)
    print("  RESULTS")
    print("=" * 60)
    print(f"  Total requests  : {stats['total']}")
    print(f"  Successful      : {stats['success']}  ({stats['success']/total*100:.1f}%)")
    print(f"  Failed          : {stats['failed']}")
    print(f"  Anomalies sent  : {stats['anomalies_sent']}")
    print(f"    velocity burst  : {stats['anomaly_velocity']}")
    print(f"    high amount     : {stats['anomaly_amount']}")
    print(f"    location jump   : {stats['anomaly_location']}")
    print(f"    combined        : {stats['anomaly_combined']}")
    print("=" * 60)
    print(f"\nCheck fraud results: curl {API_URL}/frauds | python3 -m json.tool")


def parse_args():
    parser = argparse.ArgumentParser(
        description="Fraud Detection Auto Test Script",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument(
        "--duration",
        type=int,
        default=60,
        metavar="SECONDS",
        help="How long to run (default: 60)",
    )
    parser.add_argument(
        "--rate",
        type=float,
        default=2.0,
        metavar="RPS",
        help="Requests per second (default: 2)",
    )
    parser.add_argument(
        "--anomaly-chance",
        type=float,
        default=20.0,
        metavar="PCT",
        help="Anomaly probability 0-100 (default: 20)",
    )
    args = parser.parse_args()

    if args.duration <= 0:
        parser.error("--duration must be > 0")
    if args.rate <= 0:
        parser.error("--rate must be > 0")
    if not 0 <= args.anomaly_chance <= 100:
        parser.error("--anomaly-chance must be 0-100")

    return args


def main():
    args = parse_args()
    asyncio.run(run(args.duration, args.rate, args.anomaly_chance))


main()
PYTHON
