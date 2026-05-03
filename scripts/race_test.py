import asyncio
import time

import httpx

API_URL = "http://localhost:8000/transactions"
USER_ID = "race_condition_user"
CONCURRENT_REQUESTS = 200


async def send_transaction(client, i):
    payload = {"user_id": USER_ID, "amount": 100.0 + i, "location": "Istanbul"}
    try:
        response = await client.post(API_URL, json=payload)
        print(f"Request {i} sent. Status: {response.status_code}")
        return response
    except Exception as e:
        print(f"Request {i} failed: {e}")


async def main():
    async with httpx.AsyncClient() as client:
        print(
            f"Sending {CONCURRENT_REQUESTS} concurrent requests for user: {USER_ID}..."
        )
        start_time = time.time()

        # Tüm istekleri aynı anda başlat
        tasks = [send_transaction(client, i) for i in range(CONCURRENT_REQUESTS)]
        await asyncio.gather(*tasks)

        duration = time.time() - start_time
        print(f"All requests sent in {duration:.2f} seconds.")


if __name__ == "__main__":
    asyncio.run(main())
