from fastapi import APIRouter

from app.config.settings import settings
from app.services import vector_store

router = APIRouter(tags=["health"])


@router.get("/health")
async def health():
    """Operational health check. Not part of the AI request/response flow —
    all question-answering and document ingestion happens exclusively over
    Redis Pub/Sub (see services/redis_bridge.py)."""
    return {
        "success": True,
        "status": "ok",
        "vectorStoreReady": vector_store.is_ready() if settings.gemini_api_key else False,
        "geminiConfigured": bool(settings.gemini_api_key),
    }
