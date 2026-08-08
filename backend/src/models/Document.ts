import { Schema, model, Document as MongoDocument } from "mongoose";

export type ProcessingStatus =
  | "pending"
  | "processing"
  | "completed"
  | "failed"
  | "empty"; // edge case: PDF had no extractable text

export interface IDocumentRecord extends MongoDocument {
  fileName: string;
  originalName: string;
  filePath: string;
  fileHash: string; // used to detect duplicate uploads
  fileSizeBytes: number;
  uploadDate: Date;
  processingStatus: ProcessingStatus;
  processingError?: string;
  chunkCount: number;
  pageCount: number;
  uploadedBy: Schema.Types.ObjectId;
}

const documentSchema = new Schema<IDocumentRecord>(
  {
    fileName: { type: String, required: true },
    originalName: { type: String, required: true },
    filePath: { type: String, required: true },
    fileHash: { type: String, required: true, index: true },
    fileSizeBytes: { type: Number, required: true },
    uploadDate: { type: Date, default: Date.now },
    processingStatus: {
      type: String,
      enum: ["pending", "processing", "completed", "failed", "empty"],
      default: "pending",
    },
    processingError: { type: String },
    chunkCount: { type: Number, default: 0 },
    pageCount: { type: Number, default: 0 },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

documentSchema.index({ originalName: "text" });

export const DocumentModel = model<IDocumentRecord>("Document", documentSchema);
