import asyncio
import json
import logging
from typing import AsyncIterator

from aiokafka import AIOKafkaConsumer

logger = logging.getLogger("broadcaster")


class Broadcaster:
    """In-memory pub/sub. Each subscriber gets its own asyncio.Queue."""

    def __init__(self, max_queue_size: int = 100):
        self._subscribers: set[asyncio.Queue] = set()
        self._max_queue_size = max_queue_size

    def subscribe(self) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue(maxsize=self._max_queue_size)
        self._subscribers.add(q)
        return q

    def unsubscribe(self, q: asyncio.Queue) -> None:
        self._subscribers.discard(q)

    async def publish(self, message: dict) -> None:
        for q in list(self._subscribers):
            try:
                q.put_nowait(message)
            except asyncio.QueueFull:
                logger.warning("Subscriber queue full, dropping message")


class KafkaBroadcaster:
    """Consumes a Kafka topic in the background and fan-outs to a Broadcaster."""

    def __init__(self, topic: str, bootstrap_servers: str, group_id: str):
        self.topic = topic
        self.bootstrap_servers = bootstrap_servers
        self.group_id = group_id
        self.broadcaster = Broadcaster()
        self._task: asyncio.Task | None = None
        self._consumer: AIOKafkaConsumer | None = None

    async def start(self) -> None:
        self._consumer = AIOKafkaConsumer(
            self.topic,
            bootstrap_servers=self.bootstrap_servers,
            group_id=self.group_id,
            value_deserializer=lambda m: json.loads(m.decode("utf-8")),
            auto_offset_reset="latest",
        )
        await self._consumer.start()
        self._task = asyncio.create_task(self._consume_loop())
        logger.info(f"KafkaBroadcaster started for topic '{self.topic}'")

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()
        if self._consumer:
            await self._consumer.stop()

    async def _consume_loop(self) -> None:
        try:
            async for msg in self._consumer:
                await self.broadcaster.publish(msg.value)
        except asyncio.CancelledError:
            pass
        except Exception as e:
            logger.error(f"KafkaBroadcaster consume error: {e}")

    async def stream(self) -> AsyncIterator[dict]:
        q = self.broadcaster.subscribe()
        try:
            while True:
                msg = await q.get()
                yield msg
        finally:
            self.broadcaster.unsubscribe(q)
