import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.config.settings import settings
from app.services import redis_bridge
from app.routers import health

logging.basicConfig(level=settings.log_level.upper())
logger = logging.getLogger("main")

_listener_task: asyncio.Task | None = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _listener_task
    logger.info("Starting AI service background Redis listener...")
    _listener_task = asyncio.create_task(redis_bridge.start_listeners())
    yield
    logger.info("Shutting down AI service...")
    if _listener_task:
        _listener_task.cancel()


app = FastAPI(
    title="Knowledge Base AI Service",
    description="Python/FastAPI/LangChain/LangGraph service. All question-answering and "
    "document-ingestion traffic is driven exclusively through Redis Pub/Sub; this HTTP "
    "surface only exposes an operational health check.",
    version="1.0.0",
    lifespan=lifespan,
)

app.include_router(health.router)


if __name__ == "__main__":
    # Lets the service be started with `python -m app.main` and still bind to
    # 0.0.0.0 by default (via settings.host), instead of relying on every
    # caller to remember to pass --host on the uvicorn CLI.
    import uvicorn

    uvicorn.run("app.main:app", host=settings.host, port=settings.port, reload=False)
