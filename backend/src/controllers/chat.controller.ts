import { Request, Response } from "express";
import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import { Chat } from "../models/Chat";
import { ApiError } from "../utils/ApiError";
import { asyncHandler } from "../utils/asyncHandler";
import { askQuestion } from "../services/redisPubSub.service";

const askSchema = z.object({
  sessionId: z.string().min(1).optional(),
  question: z.string().min(1, "Question cannot be empty").max(2000, "Question is too long"),
});

const MAX_HISTORY_MESSAGES = 6;

export const askQuestionController = asyncHandler(async (req: Request, res: Response) => {
  const parsed = askSchema.safeParse(req.body);
  if (!parsed.success) {
    throw ApiError.badRequest("Invalid question payload", parsed.error.flatten());
  }

  // Edge case: unnecessary/duplicate rapid queries - trim + collapse whitespace
  const question = parsed.data.question.trim().replace(/\s+/g, " ");
  if (!question) {
    throw ApiError.badRequest("Question cannot be empty");
  }

  const sessionId = parsed.data.sessionId || uuidv4();

  const priorTurns = await Chat.find({ sessionId })
    .sort({ timestamp: -1 })
    .limit(MAX_HISTORY_MESSAGES)
    .lean();
  const history = priorTurns
    .reverse()
    .map((turn) => ({ question: turn.question, answer: turn.answer }));

  // Server-Sent-Events style streaming response over plain HTTP chunked transfer.
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Session-Id": sessionId,
  });

  const send = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  send("session", { sessionId });

  try {
    const result = await askQuestion(
      { sessionId, question, history },
      (chunk) => send("chunk", { content: chunk })
    );

    await Chat.create({
      sessionId,
      question,
      answer: result.answer,
      sources: result.sources,
      suggestedQuestions: result.suggestedQuestions,
    });

    send("final", {
      answer: result.answer,
      sources: result.sources,
      suggestedQuestions: result.suggestedQuestions,
    });
  } catch (err) {
    const message = err instanceof ApiError ? err.message : "Failed to generate a response.";
    send("error", { message });
  } finally {
    res.end();
  }
});

export const getChatHistory = asyncHandler(async (req: Request, res: Response) => {
  const { sessionId } = req.params;
  if (!sessionId) throw ApiError.badRequest("sessionId is required");

  const history = await Chat.find({ sessionId }).sort({ timestamp: 1 }).lean();
  res.json({ success: true, data: history });
});
