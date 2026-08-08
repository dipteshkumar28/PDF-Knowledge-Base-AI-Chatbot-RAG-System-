from typing import List, Optional, Literal
from pydantic import BaseModel


class HistoryTurn(BaseModel):
    question: str
    answer: str


class QuestionRequest(BaseModel):
    correlationId: str
    sessionId: str
    question: str
    history: List[HistoryTurn] = []


class SourceRef(BaseModel):
    documentName: str
    pageNumber: Optional[int] = None


class ChunkResponse(BaseModel):
    correlationId: str
    type: Literal["chunk"] = "chunk"
    content: str


class FinalResponse(BaseModel):
    correlationId: str
    type: Literal["final"] = "final"
    answer: str
    sources: List[SourceRef]
    suggestedQuestions: List[str]


class ErrorResponse(BaseModel):
    correlationId: str
    type: Literal["error"] = "error"
    message: str


class DocumentJob(BaseModel):
    correlationId: str
    documentId: str
    filePath: str
    fileName: str
    action: Literal["process", "reprocess", "delete"]


class DocumentStatusUpdate(BaseModel):
    documentId: str
    status: Literal["completed", "failed", "empty"]
    error: Optional[str] = None
    chunkCount: Optional[int] = None
    pageCount: Optional[int] = None
