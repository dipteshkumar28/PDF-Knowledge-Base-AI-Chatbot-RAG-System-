export type ProcessingStatus = "pending" | "processing" | "completed" | "failed" | "empty";

export interface DocumentRecord {
  _id: string;
  fileName: string;
  originalName: string;
  fileSizeBytes: number;
  uploadDate: string;
  processingStatus: ProcessingStatus;
  processingError?: string;
  chunkCount: number;
  pageCount: number;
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

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceRef[];
  suggestedQuestions?: string[];
  isStreaming?: boolean;
  isError?: boolean;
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

export interface Paginated<T> {
  success: boolean;
  data: T[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

/** A past conversation, tracked client-side (public chat has no auth). */
export interface ChatSessionSummary {
  sessionId: string;
  title: string;
  updatedAt: string;
}
