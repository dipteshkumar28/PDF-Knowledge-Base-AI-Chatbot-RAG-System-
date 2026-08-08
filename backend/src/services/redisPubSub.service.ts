import { EventEmitter } from "events";
import { v4 as uuidv4 } from "uuid";
import { getPublisher, getSubscriber, isRedisReady } from "../config/redis";
import { env } from "../config/env";
import { ApiError } from "../utils/ApiError";

/**
 * Bridges Node.js Express requests to the Python AI service exclusively through
 * Redis Pub/Sub, as mandated by the architecture:
 *
 *   Frontend -> Node backend -> (publish) -> Redis -> Python AI service
 *   Python AI service -> (publish) -> Redis -> (subscribe) -> Node backend -> Frontend
 *
 * Direct HTTP calls between backend and python-ai are intentionally never made.
 */

export type AIResponseChunk =
  | { correlationId: string; type: "chunk"; content: string }
  | {
      correlationId: string;
      type: "final";
      answer: string;
      sources: { documentName: string; pageNumber?: number }[];
      suggestedQuestions: string[];
    }
  | { correlationId: string; type: "error"; message: string };

const bus = new EventEmitter();
bus.setMaxListeners(0);

let subscribed = false;

export async function startResponseListener(): Promise<void> {
  if (subscribed) return;
  const subscriber = getSubscriber();
  await subscriber.subscribe(env.redisChannelResponse, (message) => {
    let parsed: AIResponseChunk | null = null;
    try {
      parsed = JSON.parse(message);
    } catch (err) {
      console.error("[RedisPubSub] Failed to parse AI response message:", err);
      return;
    }
    if (!parsed?.correlationId) return;
    bus.emit(parsed.correlationId, parsed);
  });
  subscribed = true;
  console.log(`[RedisPubSub] Subscribed to "${env.redisChannelResponse}"`);
}

export interface AskQuestionPayload {
  sessionId: string;
  question: string;
  history: { question: string; answer: string }[];
}

export interface AskQuestionResult {
  answer: string;
  sources: { documentName: string; pageNumber?: number }[];
  suggestedQuestions: string[];
}

/**
 * Publishes a question to the AI service and resolves once the "final" message
 * is received. Optional onChunk callback allows streaming partial tokens to the
 * HTTP client as they arrive over Pub/Sub.
 */
export async function askQuestion(
  payload: AskQuestionPayload,
  onChunk?: (text: string) => void
): Promise<AskQuestionResult> {
  if (!isRedisReady()) {
    // Edge case: Redis disconnected / not ready
    throw ApiError.serviceUnavailable("AI service communication channel is currently unavailable. Please try again shortly.");
  }

  const publisher = getPublisher();
  const correlationId = uuidv4();

  return new Promise<AskQuestionResult>((resolve, reject) => {
    const timeout = setTimeout(() => {
      bus.removeAllListeners(correlationId);
      // Edge case: LLM / AI service timeout
      reject(ApiError.timeout("The AI service took too long to respond. Please try again."));
    }, env.aiRequestTimeoutMs);

    bus.on(correlationId, (msg: AIResponseChunk) => {
      if (msg.type === "chunk") {
        onChunk?.(msg.content);
        return;
      }
      if (msg.type === "final") {
        clearTimeout(timeout);
        bus.removeAllListeners(correlationId);
        resolve({
          answer: msg.answer,
          sources: msg.sources,
          suggestedQuestions: msg.suggestedQuestions,
        });
        return;
      }
      if (msg.type === "error") {
        clearTimeout(timeout);
        bus.removeAllListeners(correlationId);
        reject(ApiError.internal(msg.message || "AI service returned an error"));
      }
    });

    publisher
      .publish(
        env.redisChannelRequest,
        JSON.stringify({
          correlationId,
          sessionId: payload.sessionId,
          question: payload.question,
          history: payload.history,
        })
      )
      .catch((err) => {
        clearTimeout(timeout);
        bus.removeAllListeners(correlationId);
        reject(ApiError.serviceUnavailable(`Failed to publish request to AI service: ${err.message}`));
      });
  });
}

let documentStatusSubscribed = false;
const DOCUMENT_STATUS_CHANNEL = "ai:document:status";

/**
 * Subscribes to document processing status updates published by the Python
 * AI service after ingestion (extract -> chunk -> embed -> store) completes,
 * fails, or detects an empty PDF. Keeps status sync fully within Pub/Sub,
 * avoiding any direct HTTP call from python-ai back into the Node backend.
 */
export async function startDocumentStatusListener(
  onStatus: (update: {
    documentId: string;
    status: "completed" | "failed" | "empty";
    error?: string;
    chunkCount?: number;
    pageCount?: number;
  }) => Promise<void>
): Promise<void> {
  if (documentStatusSubscribed) return;
  const subscriber = getSubscriber();
  await subscriber.subscribe(DOCUMENT_STATUS_CHANNEL, async (message) => {
    try {
      const update = JSON.parse(message);
      await onStatus(update);
    } catch (err) {
      console.error("[RedisPubSub] Failed to process document status update:", err);
    }
  });
  documentStatusSubscribed = true;
  console.log(`[RedisPubSub] Subscribed to "${DOCUMENT_STATUS_CHANNEL}"`);
}

export interface ReprocessPayload {
  documentId: string;
  filePath: string;
  fileName: string;
}

/** Fire-and-forget style request for document ingestion / reprocessing, still via Pub/Sub. */
export async function requestDocumentProcessing(payload: {
  documentId: string;
  filePath: string;
  fileName: string;
  action: "process" | "reprocess" | "delete";
}): Promise<void> {
  if (!isRedisReady()) {
    throw ApiError.serviceUnavailable("AI service communication channel is currently unavailable.");
  }
  const publisher = getPublisher();
  await publisher.publish(
    "ai:document",
    JSON.stringify({
      correlationId: uuidv4(),
      ...payload,
    })
  );
}
