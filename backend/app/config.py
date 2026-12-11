from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parents[1]
PROJECT_ROOT = Path(__file__).resolve().parents[2]

class Settings(BaseSettings):
    gemini_api_key: str | None = None
    gemini_model: str = 'gemini-2.0-flash'
    chroma_persist_directory: str = str(PROJECT_ROOT / 'storage' / 'chroma')
    chroma_collection_name: str = 'koa_research'
    embedding_model: str = 'sentence-transformers/all-MiniLM-L6-v2'
    koa_documents_directory: str = str(BACKEND_ROOT / 'data' / 'koa_documents')
    rag_top_k: int = 5
    rag_chunk_size: int = 900
    rag_chunk_overlap: int = 150
    rag_max_distance: float = 1.2
    model_config = SettingsConfigDict(env_file=BACKEND_ROOT / '.env', env_file_encoding='utf-8', extra='ignore')

settings = Settings()
settings.chroma_persist_directory = str(PROJECT_ROOT / 'storage' / 'chroma')
