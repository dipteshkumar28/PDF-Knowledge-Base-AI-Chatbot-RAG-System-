from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    host: str = "0.0.0.0"
    port: int = 8000
    log_level: str = "info"

    redis_url: str = "redis://localhost:6379"
    redis_channel_request: str = "ai:request"
    redis_channel_response: str = "ai:response"
    redis_channel_document: str = "ai:document"
    redis_channel_document_status: str = "ai:document:status"

    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_embedding_model: str = "models/text-embedding-004"

    vector_store_dir: str = "vector_store"
    chunk_size: int = 1000
    chunk_overlap: int = 150
    retrieval_top_k: int = 4
    retrieval_relevance_threshold: float = 0.55

    max_history_turns: int = 6
    suggested_questions_count: int = 4

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
