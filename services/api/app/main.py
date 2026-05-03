from datetime import datetime, timedelta, timezone
import json

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from aiokafka import AIOKafkaProducer
from sse_starlette.sse import EventSourceResponse

from app.database import get_db
from app.models import FraudEvent, Transaction, TransactionStatus
from app.config import settings
from app.broadcaster import Broadcaster, KafkaBroadcaster

app = FastAPI(title="Fraud Detection API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

producer: AIOKafkaProducer = None
tx_broadcaster = Broadcaster()
fraud_kafka_broadcaster: KafkaBroadcaster = None


@app.on_event("startup")
async def startup_event():
    global producer, fraud_kafka_broadcaster
    producer = AIOKafkaProducer(
        bootstrap_servers=settings.KAFKA_BOOTSTRAP_SERVERS,
        value_serializer=lambda v: json.dumps(v).encode("utf-8"),
    )
    await producer.start()

    fraud_kafka_broadcaster = KafkaBroadcaster(
        topic="fraud_alerts",
        bootstrap_servers=settings.KAFKA_BOOTSTRAP_SERVERS,
        group_id=f"api_sse_{id(app)}",
    )
    await fraud_kafka_broadcaster.start()


@app.on_event("shutdown")
async def shutdown_event():
    await producer.stop()
    if fraud_kafka_broadcaster:
        await fraud_kafka_broadcaster.stop()


# --- Schemas ---


class TransactionCreate(BaseModel):
    user_id: str
    amount: float
    location: str


class TransactionResponse(BaseModel):
    id: int
    user_id: str
    amount: float
    location: str
    status: TransactionStatus
    created_at: datetime

    model_config = {"from_attributes": True}


class FraudEventResponse(BaseModel):
    id: int
    transaction_id: int
    user_id: str
    velocity_violation: bool
    amount_violation: bool
    location_violation: bool
    detected_at: datetime

    model_config = {"from_attributes": True}


# --- Endpoints ---


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.post("/transactions", response_model=TransactionResponse, status_code=201)
async def create_transaction(data: TransactionCreate, db: AsyncSession = Depends(get_db)):
    transaction = Transaction(
        user_id=data.user_id,
        amount=data.amount,
        location=data.location,
    )
    db.add(transaction)
    await db.commit()
    await db.refresh(transaction)

    event_data = {
        "transaction_id": transaction.id,
        "user_id": transaction.user_id,
        "amount": transaction.amount,
        "location": transaction.location,
        "created_at": transaction.created_at.isoformat(),
    }

    try:
        await producer.send_and_wait("transactions", event_data)
    except Exception as e:
        print(f"Error publishing to Kafka: {e}")

    # Broadcast to SSE subscribers
    await tx_broadcaster.publish({
        "id": transaction.id,
        "user_id": transaction.user_id,
        "amount": transaction.amount,
        "location": transaction.location,
        "status": transaction.status.value,
        "created_at": transaction.created_at.isoformat(),
    })

    return transaction


@app.get("/users/{user_id}")
async def get_user(user_id: str, db: AsyncSession = Depends(get_db)):
    exists = await db.scalar(
        select(func.count()).select_from(Transaction).where(Transaction.user_id == user_id)
    )
    if not exists:
        raise HTTPException(status_code=404, detail="User not found")
    return {"user_id": user_id}


@app.get("/users/{user_id}/transactions", response_model=list[TransactionResponse])
async def get_user_transactions(
    user_id: str,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Transaction).where(Transaction.user_id == user_id).order_by(Transaction.created_at.desc())
    )
    transactions = result.scalars().all()
    return transactions


@app.get("/frauds", response_model=list[FraudEventResponse])
async def get_frauds(
    start_time: datetime = Query(default=None),
    end_time: datetime = Query(default=None),
    limit: int = Query(default=100, ge=1, le=1000),
    db: AsyncSession = Depends(get_db),
):
    query = (
        select(FraudEvent, Transaction.user_id)
        .join(Transaction, FraudEvent.transaction_id == Transaction.id)
        .order_by(FraudEvent.detected_at.desc())
        .limit(limit)
    )

    if start_time:
        query = query.where(FraudEvent.detected_at >= start_time)
    if end_time:
        query = query.where(FraudEvent.detected_at <= end_time)

    result = await db.execute(query)
    rows = result.all()
    return [
        FraudEventResponse(
            id=fe.id,
            transaction_id=fe.transaction_id,
            user_id=user_id,
            velocity_violation=fe.velocity_violation,
            amount_violation=fe.amount_violation,
            location_violation=fe.location_violation,
            detected_at=fe.detected_at,
        )
        for fe, user_id in rows
    ]


@app.get("/stats/summary")
async def get_summary(db: AsyncSession = Depends(get_db)):
    total = await db.scalar(select(func.count()).select_from(Transaction))
    suspicious = await db.scalar(
        select(func.count()).select_from(Transaction).where(
            Transaction.status == TransactionStatus.SUSPICIOUS
        )
    )
    risky_users = await db.scalar(
        select(func.count(func.distinct(Transaction.user_id)))
        .select_from(FraudEvent)
        .join(Transaction, FraudEvent.transaction_id == Transaction.id)
    )
    total = total or 0
    suspicious = suspicious or 0
    risky_users = risky_users or 0
    fraud_rate = round((suspicious / total * 100), 1) if total > 0 else 0.0
    return {
        "total_transactions": total,
        "suspicious_transactions": suspicious,
        "fraud_rate": fraud_rate,
        "risky_users": risky_users,
    }


@app.get("/stats/timeseries")
async def get_timeseries(
    buckets: int = Query(default=12, ge=1, le=100),
    bucket_sec: int = Query(default=5, ge=1, le=3600),
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    window_start = now - timedelta(seconds=buckets * bucket_sec)

    result = await db.execute(
        select(Transaction.created_at, Transaction.status).where(
            Transaction.created_at >= window_start
        )
    )
    txns = result.all()

    bucket_data = []
    for i in range(buckets):
        b_start = window_start + timedelta(seconds=i * bucket_sec)
        b_end = b_start + timedelta(seconds=bucket_sec)
        in_bucket = [
            t for t in txns
            if b_start <= t.created_at.replace(tzinfo=timezone.utc) < b_end
        ]
        bucket_data.append({
            "bucket_start": b_start.isoformat(),
            "total": len(in_bucket),
            "suspicious": sum(1 for t in in_bucket if t.status == TransactionStatus.SUSPICIOUS),
        })

    return bucket_data


# --- SSE Streams ---


@app.get("/stream/transactions")
async def stream_transactions():
    async def event_generator():
        q = tx_broadcaster.subscribe()
        try:
            while True:
                msg = await q.get()
                yield {"event": "transaction", "data": json.dumps(msg)}
        finally:
            tx_broadcaster.unsubscribe(q)

    return EventSourceResponse(event_generator())


@app.get("/stream/frauds")
async def stream_frauds():
    async def event_generator():
        async for msg in fraud_kafka_broadcaster.stream():
            yield {"event": "fraud", "data": json.dumps(msg)}

    return EventSourceResponse(event_generator())
