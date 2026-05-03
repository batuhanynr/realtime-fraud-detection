import asyncio
import json
import logging
import socket
from datetime import datetime, timedelta, timezone

import redis.asyncio as redis
from aiokafka import AIOKafkaConsumer, AIOKafkaProducer
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import async_session
from app.models import FraudEvent, Transaction, TransactionStatus

WORKER_ID = socket.gethostname()
logging.basicConfig(level=logging.INFO, format=f"%(asctime)s [{WORKER_ID}] %(levelname)s:%(name)s:%(message)s")
logger = logging.getLogger("worker")

redis_client = redis.from_url(settings.REDIS_URL, decode_responses=True)


async def check_velocity(user_id: str, current_time: datetime) -> bool:
    key = f"user:{user_id}:velocity"
    timestamp_str = current_time.isoformat()

    # Add to list
    await redis_client.lpush(key, timestamp_str)
    # Keep only last 10
    await redis_client.ltrim(key, 0, 9)
    # Set expiry for cleanup (1 hour is enough)
    await redis_client.expire(key, 3600)

    # Get all
    timestamps = await redis_client.lrange(key, 0, -1)

    count_last_minute = 0
    one_min_ago = current_time - timedelta(minutes=1)

    for ts_str in timestamps:
        ts = datetime.fromisoformat(ts_str)
        if ts >= one_min_ago:
            count_last_minute += 1

    # Violation if > 5 (which means the 6th transaction in a minute is a violation)
    # Wait, "5'ten fazla islem yapmasi" -> so if count is > 5
    return count_last_minute > 5


async def check_location(
    user_id: str, current_location: str, current_time: datetime
) -> bool:
    key = f"user:{user_id}:last_location"
    last_loc_data = await redis_client.get(key)

    violation = False
    if last_loc_data:
        data = json.loads(last_loc_data)
        last_loc = data["location"]
        last_time = datetime.fromisoformat(data["time"])

        # Mock logic: if location changed and time diff < 5 mins
        if last_loc != current_location and (current_time - last_time) < timedelta(
            minutes=5
        ):
            violation = True

    # Update with current
    new_data = json.dumps(
        {"location": current_location, "time": current_time.isoformat()}
    )
    await redis_client.set(key, new_data, ex=3600)

    return violation


async def check_amount(
    user_id: str, current_amount: float, db: AsyncSession, current_time: datetime
) -> bool:
    key = f"user:{user_id}:24h_avg"
    avg_amount_str = await redis_client.get(key)

    if avg_amount_str is None:
        # Calculate from DB
        one_day_ago = current_time - timedelta(days=1)
        result = await db.execute(
            select(func.avg(Transaction.amount)).where(
                Transaction.user_id == user_id, Transaction.created_at >= one_day_ago
            )
        )
        avg_amount = result.scalar()
        if avg_amount is None:
            avg_amount = 0.0

        # Cache for 5 minutes
        await redis_client.set(key, str(avg_amount), ex=300)
    else:
        avg_amount = float(avg_amount_str)

    if avg_amount > 0 and current_amount > (avg_amount * 3):
        return True
    return False


async def process_transaction(msg_data: dict, producer: AIOKafkaProducer):
    tx_id = msg_data["transaction_id"]
    user_id = msg_data["user_id"]
    amount = msg_data["amount"]
    location = msg_data["location"]
    created_at = datetime.fromisoformat(msg_data["created_at"])

    lock_key = f"lock:user:{user_id}"

    # Acquire Redis distributed lock
    async with redis_client.lock(lock_key, timeout=10, blocking_timeout=5):
        logger.info(f"--- LOCK ACQUIRED for user {user_id} (tx: {tx_id}) ---")
        async with async_session() as db:
            logger.info(f"Processing tx {tx_id} for user {user_id}")

            # Check rules
            v_violation = await check_velocity(user_id, created_at)
            l_violation = await check_location(user_id, location, created_at)
            a_violation = await check_amount(user_id, amount, db, created_at)

            violations_count = sum([v_violation, l_violation, a_violation])

            logger.info(
                f"Tx {tx_id} Violations - Velocity: {v_violation}, Location: {l_violation}, Amount: {a_violation}"
            )

            if violations_count >= 2:
                logger.warning(f"FRAUD DETECTED for tx {tx_id}! Mark as suspicious.")
                # Mark tx as suspicious
                await db.execute(
                    update(Transaction)
                    .where(Transaction.id == tx_id)
                    .values(status=TransactionStatus.SUSPICIOUS)
                )

                # Create fraud event
                fraud_event = FraudEvent(
                    transaction_id=tx_id,
                    velocity_violation=v_violation,
                    amount_violation=a_violation,
                    location_violation=l_violation,
                    detected_at=datetime.now(timezone.utc),
                )
                db.add(fraud_event)
                await db.commit()
                await db.refresh(fraud_event)

                # Publish Fraud Alert to Kafka
                alert_msg = {
                    "fraud_event_id": fraud_event.id,
                    "transaction_id": tx_id,
                    "user_id": user_id,
                    "violations": {
                        "velocity": v_violation,
                        "amount": a_violation,
                        "location": l_violation,
                    },
                    "detected_at": fraud_event.detected_at.isoformat(),
                }

                try:
                    await producer.send_and_wait("fraud_alerts", alert_msg)
                    logger.info(f"Published fraud alert for tx {tx_id} to Kafka.")
                except Exception as e:
                    logger.error(f"Failed to publish fraud alert: {e}")
        logger.info(f"--- LOCK RELEASED for user {user_id} (tx: {tx_id}) ---")


async def main():
    producer = AIOKafkaProducer(
        bootstrap_servers=settings.KAFKA_BOOTSTRAP_SERVERS,
        value_serializer=lambda v: json.dumps(v).encode("utf-8"),
    )

    consumer = AIOKafkaConsumer(
        "transactions",
        bootstrap_servers=settings.KAFKA_BOOTSTRAP_SERVERS,
        group_id="fraud_detector_group",
        value_deserializer=lambda m: json.loads(m.decode("utf-8")),
        auto_offset_reset="earliest",
    )

    # Wait until Kafka is ready
    while True:
        try:
            await producer.start()
            logger.info("Kafka Producer started successfully.")
            await consumer.start()
            logger.info("Kafka Consumer started successfully.")
            break
        except Exception as e:
            logger.error(f"Waiting for Kafka... {e}")
            await asyncio.sleep(5)

    try:
        async for msg in consumer:
            try:
                await process_transaction(msg.value, producer)
            except Exception as e:
                logger.error(f"Error processing message: {e}")
    finally:
        await consumer.stop()
        await producer.stop()


if __name__ == "__main__":
    asyncio.run(main())
