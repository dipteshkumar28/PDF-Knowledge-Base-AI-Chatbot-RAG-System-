import asyncio
import json
import logging

import redis
import redis.asyncio as aioredis  

from app.config.settings import settings
from app.models.schemas import (
    QuestionRequest,
    DocumentJob,
)
from app.graph.workflow import run_workflow
from app.services import document_processor

logger = logging.getLogger("redis_bridge")

# A plain (blocking) client used from worker threads for publishing, since the
# LangGraph node callbacks and PDF processing are synchronous/blocking calls
# executed via asyncio.to_thread.
_sync_client: redis.Redis | None = None


def get_sync_client() -> redis.Redis:
    global _sync_client
    if _sync_client is None:
        _sync_client = redis.Redis.from_url(settings.redis_url, decode_responses=True)
    return _sync_client


def _publish_sync(channel: str, payload: dict) -> None:
    try:
        get_sync_client().publish(channel, json.dumps(payload))
    except Exception as exc:
        # Edge case: Redis disconnects mid-flight. Log and continue; the Node
        # backend's request will eventually time out and surface a clean error.
        logger.error("Failed to publish to %s: %s", channel, exc)


def _handle_question_blocking(req: QuestionRequest) -> None:
    def on_chunk(text: str) -> None:
        _publish_sync(
            settings.redis_channel_response,
            {"correlationId": req.correlationId, "type": "chunk", "content": text},
        )

    try:
        result = run_workflow(
            session_id=req.sessionId,
            question=req.question,
            history=[h.model_dump() for h in req.history],
            on_chunk=on_chunk,
        )
    except Exception as exc:
        logger.exception("Workflow execution failed")
        _publish_sync(
            settings.redis_channel_response,
            {"correlationId": req.correlationId, "type": "error", "message": str(exc)},
        )
        return

    if result.get("error"):
        _publish_sync(
            settings.redis_channel_response,
            {"correlationId": req.correlationId, "type": "error", "message": result["error"]},
        )
        return

    _publish_sync(
        settings.redis_channel_response,
        {
            "correlationId": req.correlationId,
            "type": "final",
            "answer": result.get("answer", ""),
            "sources": result.get("sources", []),
            "suggestedQuestions": result.get("suggested_questions", []),
        },
    )


def _handle_document_job_blocking(job: DocumentJob) -> None:
    if job.action == "delete":
        try:
            document_processor.delete_document(job.documentId)
        except Exception as exc:
            logger.error("Failed to delete vectors for %s: %s", job.documentId, exc)
        return  # deletion status is reflected by Mongo doc removal in backend, no publish needed

    result = document_processor.process_document(job.filePath, job.documentId, job.fileName)
    _publish_sync(
        settings.redis_channel_document_status,
        {
            "documentId": job.documentId,
            "status": result.status,
            "error": result.error,
            "chunkCount": result.chunk_count,
            "pageCount": result.page_count,
        },
    )


async def _dispatch_question(message: str) -> None:
    try:
        req = QuestionRequest.model_validate_json(message)
    except Exception as exc:
        logger.error("Invalid question request payload: %s", exc)
        return
    # Run blocking workflow in a thread so multiple questions can be processed
    # concurrently without blocking the asyncio event loop (edge case:
    # multiple users asking questions simultaneously).
    await asyncio.to_thread(_handle_question_blocking, req)


async def _dispatch_document_job(message: str) -> None:
    try:
        job = DocumentJob.model_validate_json(message)
    except Exception as exc:
        logger.error("Invalid document job payload: %s", exc)
        return
    await asyncio.to_thread(_handle_document_job_blocking, job)


async def start_listeners() -> None:
    """Subscribes to the request channels and dispatches each message as an
    independent asyncio task, so slow requests never block new ones."""
    client = aioredis.from_url(settings.redis_url, decode_responses=True)
    pubsub = client.pubsub()
    await pubsub.subscribe(settings.redis_channel_request, settings.redis_channel_document)
    logger.info(
        "Subscribed to '%s' and '%s'",
        settings.redis_channel_request,
        settings.redis_channel_document,
    )

    backoff = 1
    while True:
        try:
            async for message in pubsub.listen():
                if message.get("type") != "message":
                    continue
                channel = message["channel"]
                data = message["data"]
                if channel == settings.redis_channel_request:
                    asyncio.create_task(_dispatch_question(data))
                elif channel == settings.redis_channel_document:
                    asyncio.create_task(_dispatch_document_job(data))
                backoff = 1  # reset backoff after a healthy receive loop
        except Exception as exc:
            # Edge case: Redis disconnects - reconnect with backoff instead of crashing.
            logger.error("Redis listener error, reconnecting in %ss: %s", backoff, exc)
            await asyncio.sleep(backoff)
            backoff = min(backoff * 2, 30)
            try:
                client = aioredis.from_url(settings.redis_url, decode_responses=True)
                pubsub = client.pubsub()
                await pubsub.subscribe(
                    settings.redis_channel_request, settings.redis_channel_document
                )
            except Exception as reconnect_exc:
                logger.error("Reconnect attempt failed: %s", reconnect_exc)
