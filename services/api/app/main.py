from datetime import datetime, timezone
import json

from fastapi import Depends, FastAPI, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from aiokafka import AIOKafkaProducer

from app.database import get_db
from app.models import FraudEvent, Transaction, TransactionStatus
from app.config import settings

app = FastAPI(title="Fraud Detection API", version="0.1.0")

producer: AIOKafkaProducer = None

@app.on_event("startup")
async def startup_event():
    global producer
    producer = AIOKafkaProducer(
        bootstrap_servers=settings.KAFKA_BOOTSTRAP_SERVERS,
        value_serializer=lambda v: json.dumps(v).encode('utf-8')
    )
    await producer.start()

@app.on_event("shutdown")
async def shutdown_event():
    await producer.stop()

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

    # Publish to Kafka
    event_data = {
        "transaction_id": transaction.id,
        "user_id": transaction.user_id,
        "amount": transaction.amount,
        "location": transaction.location,
        "created_at": transaction.created_at.isoformat()
    }

    try:
        await producer.send_and_wait("transactions", event_data)
    except Exception as e:
        print(f"Error publishing to Kafka: {e}")

    return transaction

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
    db: AsyncSession = Depends(get_db),
):
    query = select(FraudEvent).order_by(FraudEvent.detected_at.desc())

    if start_time:
        query = query.where(FraudEvent.detected_at >= start_time)
    if end_time:
        query = query.where(FraudEvent.detected_at <= end_time)

    result = await db.execute(query)
    frauds = result.scalars().all()
    return frauds
