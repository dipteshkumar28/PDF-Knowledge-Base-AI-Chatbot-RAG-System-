import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env";
import { isRedisReady } from "./config/redis";
import authRoutes from "./routes/auth.routes";
import documentRoutes from "./routes/document.routes";
import chatRoutes from "./routes/chat.routes";
import dashboardRoutes from "./routes/dashboard.routes";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";

const app = express();

app.use(helmet());
app.use(cors({ origin: env.clientUrl, credentials: true }));
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan(env.nodeEnv === "development" ? "dev" : "combined"));

app.get("/health", (_req, res) => {
  res.json({
    success: true,
    status: "ok",
    redis: isRedisReady() ? "ready" : "unavailable",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/admin/auth", authRoutes);
app.use("/api/admin/documents", documentRoutes);
app.use("/api/admin/dashboard", dashboardRoutes);
app.use("/api/chat", chatRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
