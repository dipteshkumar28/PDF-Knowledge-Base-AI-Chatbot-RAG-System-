import dotenv from "dotenv";
dotenv.config();

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${name}`);
  } 
  return value;
}

export const env = {
  port: parseInt(process.env.PORT || "5000", 10),
  nodeEnv: process.env.NODE_ENV || "development",
  clientUrl: process.env.CLIENT_URL || "http://localhost:3000",

  mongoUri: required("MONGO_URI", "mongodb://localhost:27017/kb_chatbot"),

  redisUrl: required("REDIS_URL", "redis://localhost:6379"),
  redisChannelRequest: process.env.REDIS_CHANNEL_REQUEST || "ai:request",
  redisChannelResponse: process.env.REDIS_CHANNEL_RESPONSE || "ai:response",

  jwtSecret: required("JWT_SECRET", "dev_secret_change_me"),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",

  uploadDir: process.env.UPLOAD_DIR || "uploads",
  maxFileSizeMb: parseInt(process.env.MAX_FILE_SIZE_MB || "25", 10),

  aiRequestTimeoutMs: parseInt(process.env.AI_REQUEST_TIMEOUT_MS || "30000", 10),
};
