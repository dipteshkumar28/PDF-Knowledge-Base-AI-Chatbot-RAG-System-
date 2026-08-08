import app from "./app";
import { env } from "./config/env";
import { connectDB } from "./config/db";
import { initRedis } from "./config/redis";
import {
  startResponseListener,
  startDocumentStatusListener,
} from "./services/redisPubSub.service";
import { DocumentModel } from "./models/Document";

async function bootstrap() {
  // 1. Connect to MongoDB (required — app can't work without it)
  await connectDB();

  // 2. Start HTTP server immediately so the app is reachable right away,
  //    even before Redis finishes connecting. Redis retries in the background.
  const httpServer = app.listen(env.port, () => { 
    console.log(`[Server] Backend listening on port ${env.port} (${env.nodeEnv})`);
  });

  // If the port is already taken (e.g. a stale process from an earlier run
  // still holding it), fail loudly and exit instead of silently continuing —
  // otherwise Postman/frontend keep talking to the OLD process while this
  // one limps along broken, which is very confusing to debug.
  httpServer.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.error(
        `[Server] FATAL: Port ${env.port} is already in use by another process.\n` +
          `  Windows: netstat -ano | findstr :${env.port}   then   taskkill /PID <pid> /F\n` +
          `  Mac/Linux: lsof -i :${env.port}   then   kill -9 <pid>`
      );
    } else {
      console.error("[Server] FATAL: Failed to start HTTP server:", err);
    }
    process.exit(1);
  });

  // 3. Initialise Redis in the background — non-blocking.
  //    The reconnectStrategy in redis.ts will keep retrying until Redis is up.
  initRedis();

  // 4. Start Pub/Sub listeners — these internally wait for the subscriber
  //    client to be ready before subscribing, so they are safe to call right
  //    after initRedis() even if the connection isn't established yet.
  waitAndSubscribe();
}

/** Polls until the Redis subscriber client is ready, then sets up listeners. */
async function waitAndSubscribe(retries = 0): Promise<void> {
  const { isRedisReady } = await import("./config/redis");

  if (!isRedisReady()) {
    if (retries === 0) {
      console.log("[Server] Waiting for Redis before starting Pub/Sub listeners...");
    }
    // Check again in 2s — Redis reconnect will eventually succeed
    setTimeout(() => waitAndSubscribe(retries + 1), 2000);
    return;
  }

  try {
    await startResponseListener();

    await startDocumentStatusListener(async (update) => {
      const doc = await DocumentModel.findById(update.documentId);
      if (!doc) return;
      doc.processingStatus = update.status;
      if (update.error) doc.processingError = update.error;
      if (typeof update.chunkCount === "number") doc.chunkCount = update.chunkCount;
      if (typeof update.pageCount === "number") doc.pageCount = update.pageCount;
      await doc.save();
    });

    console.log("[Server] Redis Pub/Sub listeners active.");
  } catch (err) {
    console.error("[Server] Failed to start Pub/Sub listeners, will retry:", (err as Error).message);
    setTimeout(() => waitAndSubscribe(retries + 1), 3000);
  }
}

bootstrap().catch((err) => {
  console.error("[Bootstrap] Fatal error during startup:", err);
  process.exit(1);
});

process.on("unhandledRejection", (reason) => {
  console.error("[UnhandledRejection]", reason);
});
process.on("uncaughtException", (err) => {
  // Log and exit rather than limping along in an unknown state — nodemon
  // (dev) or your process manager (prod) will restart cleanly. Continuing
  // after a truly uncaught exception risks silent, hard-to-debug breakage
  // like an old process staying alive while a new one thinks it's running.
  console.error("[UncaughtException] Fatal, exiting:", err);
  process.exit(1);
});