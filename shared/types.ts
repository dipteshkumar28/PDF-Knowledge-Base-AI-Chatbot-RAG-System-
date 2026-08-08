/**
 * Shared type contracts between the frontend and backend.
 * The Python AI service is a separate runtime and communicates only via
 * Redis Pub/Sub (see python-ai/app/models/schemas.py for its message shapes).
 */

export type ProcessingStatus = "pending" | "processing" | "completed" | "failed" | "empty";

export interface DocumentRecord {
  _id: string;
  fileName: string;
  originalName: string;
  filePath: string;
  fileHash: string;
  fileSizeBytes: number;
  uploadDate: string;
  processingStatus: ProcessingStatus;
  processingError?: string;
  chunkCount: number;
  pageCount: number;
  uploadedBy: string;
}

export interface SourceRef {
  documentName: string;
  pageNumber?: number;
}

export interface ChatTurn {
  _id: string;
  sessionId: string;
  question: string;
  answer: string;
  sources: SourceRef[];
  suggestedQuestions: string[];
  timestamp: string;
}

export interface DashboardStats {
  totalUploadedPdfs: number;
  totalChatSessions: number;
  totalQuestionsAsked: number;
  recentUploadedDocuments: DocumentRecord[];
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: "admin";
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

/** Server-Sent-Events payloads streamed from POST /api/chat/ask */
export type ChatStreamEvent =
  | { event: "session"; data: { sessionId: string } }
  | { event: "chunk"; data: { content: string } }
  | { event: "final"; data: { answer: string; sources: SourceRef[]; suggestedQuestions: string[] } }
  | { event: "error"; data: { message: string } };
