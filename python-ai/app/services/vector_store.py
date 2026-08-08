import json
import os
import logging
from typing import List, Dict, Optional
from threading import Lock

from langchain_community.vectorstores import FAISS
from langchain_community.vectorstores.utils import DistanceStrategy
from langchain_google_genai import GoogleGenerativeAIEmbeddings
from langchain_core.documents import Document
from langsmith import traceable
from app.config.settings import settings
from dotenv import load_dotenv
load_dotenv()
logger = logging.getLogger("vector_store")

_INDEX_DIR = settings.vector_store_dir
_IDS_SIDECAR = os.path.join(_INDEX_DIR, "doc_ids.json")

_lock = Lock()
_vectorstore: Optional[FAISS] = None
_doc_id_to_vector_ids: Dict[str, List[str]] = {}

@traceable(name="Initialize Vector Store")
def _embeddings() -> GoogleGenerativeAIEmbeddings:
    if not settings.gemini_api_key:
        # Edge case: missing API key. Fail loudly and early so the caller can
        # surface a clear "AI service misconfigured" error instead of a cryptic
        # downstream exception.
        raise RuntimeError("GEMINI_API_KEY is not configured for the AI service.")
    return GoogleGenerativeAIEmbeddings(
        model=settings.gemini_embedding_model,
        google_api_key=settings.gemini_api_key,
    )


def _load_sidecar() -> None:
    global _doc_id_to_vector_ids
    if os.path.exists(_IDS_SIDECAR):
        with open(_IDS_SIDECAR, "r") as f:
            _doc_id_to_vector_ids = json.load(f)
    else:
        _doc_id_to_vector_ids = {}


def _save_sidecar() -> None:
    os.makedirs(_INDEX_DIR, exist_ok=True)
    with open(_IDS_SIDECAR, "w") as f:
        json.dump(_doc_id_to_vector_ids, f)


def get_vectorstore() -> FAISS:
    """Lazily loads the persisted FAISS index, or creates an empty one."""
    global _vectorstore
    with _lock:
        if _vectorstore is not None:
            return _vectorstore

        _load_sidecar()
        embeddings = _embeddings()

        if os.path.exists(os.path.join(_INDEX_DIR, "index.faiss")):
            try:
                _vectorstore = FAISS.load_local(
                    _INDEX_DIR,
                    embeddings,
                    allow_dangerous_deserialization=True,
                    distance_strategy=DistanceStrategy.COSINE,
                )
                logger.info("Loaded existing FAISS index from %s", _INDEX_DIR)
                return _vectorstore
            except Exception as exc:  # Edge case: vector DB not ready / corrupt index
                logger.error("Failed to load FAISS index, starting fresh: %s", exc)

        # Bootstrap an empty index with a throwaway document, then clear it,
        # since FAISS.from_texts requires at least one text to infer dimension.
        # Cosine distance is used (rather than the default L2) so relevance
        # scores are bounded 0-1, which the LangGraph workflow uses to decide
        # whether a question is answerable from the knowledge base or should
        # fall back to the model's general knowledge.
        _vectorstore = FAISS.from_texts(
            ["__init__"],
            embeddings,
            metadatas=[{"bootstrap": True}],
            distance_strategy=DistanceStrategy.COSINE,
        )
        ids = list(_vectorstore.index_to_docstore_id.values())
        _vectorstore.delete(ids)
        os.makedirs(_INDEX_DIR, exist_ok=True)
        _vectorstore.save_local(_INDEX_DIR)
        logger.info("Created new FAISS index at %s", _INDEX_DIR)
        return _vectorstore


def is_ready() -> bool:
    try:
        get_vectorstore()
        return True
    except Exception as exc:
        logger.error("Vector store not ready: %s", exc)
        return False


def add_document_chunks(document_id: str, document_name: str, chunks: List[Dict]) -> int:
    """chunks: list of {"text": str, "page": Optional[int]}. Returns chunk count added."""
    if not chunks:
        return 0
    vs = get_vectorstore()
    texts = [c["text"] for c in chunks]
    metadatas = [
        {"document_id": document_id, "document_name": document_name, "page": c.get("page")}
        for c in chunks
    ]
    with _lock:
        ids = vs.add_texts(texts, metadatas=metadatas)
        _doc_id_to_vector_ids[document_id] = ids
        vs.save_local(_INDEX_DIR)
        _save_sidecar()
    return len(ids)


def delete_document(document_id: str) -> None:
    vs = get_vectorstore()
    with _lock:
        ids = _doc_id_to_vector_ids.get(document_id, [])
        if ids:
            vs.delete(ids)
            del _doc_id_to_vector_ids[document_id]
            vs.save_local(_INDEX_DIR)
            _save_sidecar()

@traceable(name="Similarity Search")
def similarity_search(query: str, k: Optional[int] = None) -> List[Document]:
    vs = get_vectorstore()
    k = k or settings.retrieval_top_k
    try:
        return vs.similarity_search(query, k=k)
    except Exception as exc:
        logger.error("Similarity search failed: %s", exc)
        return []

@traceable(name="Similarity Search with Relevance")
def similarity_search_with_relevance(query: str, k: Optional[int] = None) -> List[tuple[Document, float]]:
    """Returns (document, relevance) pairs, relevance in [0, 1] (higher = more
    relevant), using cosine similarity. Used to decide whether a question can
    be grounded in the knowledge base or should fall back to the model's own
    general knowledge (e.g. "what's the capital of India")."""
    vs = get_vectorstore()
    k = k or settings.retrieval_top_k
    try:
        return vs.similarity_search_with_relevance_scores(query, k=k)
    except Exception as exc:
        logger.error("Relevance-scored similarity search failed: %s", exc)
        return []
