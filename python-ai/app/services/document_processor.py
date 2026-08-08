import logging
from dataclasses import dataclass
from typing import Optional

from pypdf import PdfReader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langsmith import traceable
from app.config.settings import settings
from app.services import vector_store
from dotenv import load_dotenv
load_dotenv()
logger = logging.getLogger("document_processor")


@dataclass
class ProcessingResult:
    status: str  # "completed" | "failed" | "empty"
    chunk_count: int = 0
    page_count: int = 0
    error: Optional[str] = None

@traceable(name="Extract Pages")
def _extract_pages(file_path: str) -> list[str]:
    reader = PdfReader(file_path)
    pages = []
    for page in reader.pages:
        try:
            text = page.extract_text() or ""
        except Exception as exc:  # corrupt/unsupported page content
            logger.warning("Failed to extract a page, skipping: %s", exc)
            text = ""
        pages.append(text)
    return pages

@traceable(name="Process Document")
def process_document(file_path: str, document_id: str, document_name: str) -> ProcessingResult:
    try:
        pages = _extract_pages(file_path)
    except Exception as exc:
        logger.error("Failed to read PDF %s: %s", file_path, exc)
        return ProcessingResult(status="failed", error=f"Could not read PDF: {exc}")

    page_count = len(pages)

    # Edge case: empty PDF (no extractable text, e.g. scanned image-only PDF)
    non_empty_pages = [p for p in pages if p.strip()]
    if not non_empty_pages:
        return ProcessingResult(status="empty", page_count=page_count, error="No extractable text found in PDF.")

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=settings.chunk_size,
        chunk_overlap=settings.chunk_overlap,
        separators=["\n\n", "\n", ". ", " ", ""],
    )

    chunks = []
    for page_index, page_text in enumerate(pages, start=1):
        if not page_text.strip():
            continue
        for piece in splitter.split_text(page_text):
            if piece.strip():
                chunks.append({"text": piece, "page": page_index})

    if not chunks:
        return ProcessingResult(status="empty", page_count=page_count, error="No usable text chunks after splitting.")

    try:
        chunk_count = vector_store.add_document_chunks(document_id, document_name, chunks)
    except Exception as exc:
        logger.error("Embedding/storage failed for %s: %s", document_id, exc)
        return ProcessingResult(
            status="failed", page_count=page_count, error=f"Embedding/storage failed: {exc}"
        )

    return ProcessingResult(status="completed", chunk_count=chunk_count, page_count=page_count)


def delete_document(document_id: str) -> None:
    vector_store.delete_document(document_id)
