import { createClient, RedisClientType } from "redis";
import { env } from "./env";

let publisher: RedisClientType | null = null;
let subscriber: RedisClientType | null = null;

function buildClient(label: string): RedisClientType {
  const client: RedisClientType = createClient({
    url: env.redisUrl,
    socket: {
      reconnectStrategy: (retries) => {
        // Cap backoff at 10s so it keeps retrying without flooding logs
        const delay = Math.min(retries * 500, 10000);
        console.warn(`[Redis:${label}] Reconnecting in ${delay}ms (attempt ${retries})`);
        return delay;
      },
    },
  });

  client.on("error", (err) => console.error(`[Redis:${label}] Error:`, err.message));
  client.on("connect", () => console.log(`[Redis:${label}] Connected`));
  client.on("reconnecting", () => console.warn(`[Redis:${label}] Reconnecting...`));
  client.on("ready", () => console.log(`[Redis:${label}] Ready`));

  return client;
}

/**
 * Initialises Redis clients and begins connecting in the background.
 * The server starts immediately — Redis errors are logged but do NOT
 * crash the process. Connections are retried automatically via
 * reconnectStrategy until Redis becomes available.
 */
export function initRedis(): void {
  if (publisher && subscriber) return;

  publisher = buildClient("publisher");
  subscriber = buildClient("subscriber");

  // Connect in the background — do NOT await so the HTTP server can start
  // even when Redis is temporarily unavailable (e.g. starting services in
  // different order during local dev).
  publisher.connect().catch((err) =>
    console.error("[Redis:publisher] Initial connect failed, will retry:", err.message)
  );
  subscriber.connect().catch((err) =>
    console.error("[Redis:subscriber] Initial connect failed, will retry:", err.message)
  );
}

export function getPublisher(): RedisClientType {
  if (!publisher) throw new Error("Redis publisher not initialized. Call initRedis() first.");
  return publisher;
}

export function getSubscriber(): RedisClientType {
  if (!subscriber) throw new Error("Redis subscriber not initialized. Call initRedis() first.");
  return subscriber;
}

export function isRedisReady(): boolean {
  return Boolean(publisher?.isReady && subscriber?.isReady);
}