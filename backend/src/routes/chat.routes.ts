import { Router } from "express";
import rateLimit from "express-rate-limit";
import { askQuestionController, getChatHistory } from "../controllers/chat.controller";

const router = Router();

// Edge case: throttle unnecessary/spammy queries from a single client
const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many questions sent. Please slow down." },
});

router.post("/ask", chatLimiter, askQuestionController);
router.get("/history/:sessionId", getChatHistory);

export default router;
