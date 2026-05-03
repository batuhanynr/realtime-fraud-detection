import os

import httpx
from fastmcp import FastMCP

API_URL = os.environ.get("API_URL", "http://api:8000")

mcp = FastMCP("fraud-detect-mcp")


@mcp.tool
async def get_recent_frauds(
    start_time: str | None = None,
    end_time: str | None = None,
) -> list[dict]:
    """Return fraud events from the API. Optional ISO 8601 time range filters."""
    params = {}
    if start_time:
        params["start_time"] = start_time
    if end_time:
        params["end_time"] = end_time

    async with httpx.AsyncClient(timeout=10.0) as client:
        r = await client.get(f"{API_URL}/frauds", params=params)
        r.raise_for_status()
        return r.json()


@mcp.tool
async def check_user_status(user_id: str) -> dict:
    """Return a user's transaction summary: total count, suspicious count, risk level, and recent transactions."""
    async with httpx.AsyncClient(timeout=10.0) as client:
        r = await client.get(f"{API_URL}/users/{user_id}/transactions")
        r.raise_for_status()
        txs = r.json()

    total = len(txs)
    suspicious = sum(1 for t in txs if t.get("status") == "suspicious")
    ratio = (suspicious / total) if total else 0.0

    if ratio >= 0.5:
        risk = "high"
    elif ratio >= 0.2:
        risk = "medium"
    else:
        risk = "low"

    return {
        "user_id": user_id,
        "total_transactions": total,
        "suspicious_transactions": suspicious,
        "risk_level": risk,
        "recent_transactions": txs[:10],
    }


if __name__ == "__main__":
    mcp.run(transport="streamable-http", host="0.0.0.0", port=8001)
