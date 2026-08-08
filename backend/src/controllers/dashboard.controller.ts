import { Request, Response } from "express";
import { DocumentModel } from "../models/Document";
import { Chat } from "../models/Chat";
import { asyncHandler } from "../utils/asyncHandler";

export const getDashboardStats = asyncHandler(async (_req: Request, res: Response) => {
  const [totalPdfs, totalQuestions, sessionIds, recentDocuments] = await Promise.all([
    DocumentModel.countDocuments(),
    Chat.countDocuments(),
    Chat.distinct("sessionId"),
    DocumentModel.find().sort({ uploadDate: -1 }).limit(5),
  ]);

  res.json({
    success: true,
    data: {
      totalUploadedPdfs: totalPdfs,
      totalChatSessions: sessionIds.length,
      totalQuestionsAsked: totalQuestions,
      recentUploadedDocuments: recentDocuments,
    },
  });
});
