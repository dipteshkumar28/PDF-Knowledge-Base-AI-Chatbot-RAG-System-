import { Request, Response } from "express";
import fs from "fs";
import crypto from "crypto";
import path from "path";
import { DocumentModel } from "../models/Document";
import { ApiError } from "../utils/ApiError";
import { asyncHandler } from "../utils/asyncHandler";
import { requestDocumentProcessing } from "../services/redisPubSub.service";
import { AuthedRequest } from "../middleware/auth";

function hashFile(filePath: string): string {
  const buffer = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export const uploadDocument = asyncHandler(async (req: AuthedRequest, res: Response) => {
  const file = req.file;
  if (!file) {
    throw ApiError.badRequest("No file uploaded. Attach a PDF under field 'file'.");
  }

  // Edge case: empty PDF (0 bytes)
  if (file.size === 0) {
    fs.unlinkSync(file.path);
    throw ApiError.badRequest("The uploaded file is empty.");
  }

  const fileHash = hashFile(file.path);

  // Edge case: duplicate uploads (same content, possibly different filename)
  const duplicate = await DocumentModel.findOne({ fileHash });
  if (duplicate) {
    fs.unlinkSync(file.path); // remove the redundant copy from disk
    throw ApiError.conflict(
      `This file was already uploaded as "${duplicate.originalName}" (status: ${duplicate.processingStatus}).`
    );
  }

  const doc = await DocumentModel.create({
    fileName: file.filename,
    originalName: file.originalname,
    filePath: file.path,
    fileHash,
    fileSizeBytes: file.size,
    processingStatus: "pending",
    uploadedBy: req.user!.id,
  });

  // Kick off async ingestion in the Python AI service via Redis Pub/Sub.
  // The AI service will update processing status through its own callback
  // (in a production system) or the client can poll GET /api/admin/documents.
  try {
    await requestDocumentProcessing({
      documentId: String(doc._id),
      filePath: doc.filePath,
      fileName: doc.originalName,
      action: "process",
    });
    doc.processingStatus = "processing";
    await doc.save();
  } catch (err) {
    // Edge case: Redis / AI service not ready when upload happens.
    // Document stays "pending" so admin can retry via Reprocess.
    console.warn("[Upload] Could not notify AI service:", (err as Error).message);
  }

  res.status(201).json({ success: true, data: doc });
});

export const listDocuments = asyncHandler(async (req: Request, res: Response) => {
  const { search, page = "1", limit = "20" } = req.query as Record<string, string>;

  const filter: Record<string, unknown> = {};
  if (search && search.trim()) {
    filter.originalName = { $regex: search.trim(), $options: "i" };
  }

  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);

  const [items, total] = await Promise.all([
    DocumentModel.find(filter)
      .sort({ uploadDate: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    DocumentModel.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: items,
    pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
  });
});

export const deleteDocument = asyncHandler(async (req: Request, res: Response) => {
  const doc = await DocumentModel.findById(req.params.id);
  if (!doc) throw ApiError.notFound("Document not found");

  await requestDocumentProcessing({
    documentId: String(doc._id),
    filePath: doc.filePath,
    fileName: doc.originalName,
    action: "delete",
  }).catch((err) => {
    console.warn("[Delete] Could not notify AI service to remove vectors:", err.message);
  });

  if (fs.existsSync(doc.filePath)) {
    fs.unlinkSync(doc.filePath);
  }
  await doc.deleteOne();

  res.json({ success: true, message: "Document deleted" });
});

export const reprocessDocument = asyncHandler(async (req: Request, res: Response) => {
  const doc = await DocumentModel.findById(req.params.id);
  if (!doc) throw ApiError.notFound("Document not found");

  if (!fs.existsSync(doc.filePath)) {
    throw ApiError.badRequest("Original file is missing from storage; please re-upload.");
  }

  doc.processingStatus = "processing";
  doc.processingError = undefined;
  await doc.save();

  await requestDocumentProcessing({
    documentId: String(doc._id),
    filePath: doc.filePath,
    fileName: doc.originalName,
    action: "reprocess",
  });

  res.json({ success: true, data: doc });
});

