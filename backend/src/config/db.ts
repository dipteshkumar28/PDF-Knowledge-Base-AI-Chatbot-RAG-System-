import mongoose from "mongoose";
import { env } from "./env";

export async function connectDB(): Promise<void> {
  mongoose.set("strictQuery", true);

  const connectWithRetry = async (retries = 5, delayMs = 3000): Promise<void> => {
    try {
      await mongoose.connect(env.mongoUri);
      console.log("[MongoDB] Connected successfully");
    } catch (err) {
      if (retries <= 0) {
        console.error("[MongoDB] Failed to connect after multiple retries", err);
        throw err;
      }
      console.warn(`[MongoDB] Connection failed, retrying in ${delayMs}ms... (${retries} left)`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      return connectWithRetry(retries - 1, delayMs);
    }
  };

  await connectWithRetry();

  mongoose.connection.on("disconnected", () => {
    console.warn("[MongoDB] Disconnected");
  });
  mongoose.connection.on("error", (err) => {
    console.error("[MongoDB] Error:", err);
  });
}
