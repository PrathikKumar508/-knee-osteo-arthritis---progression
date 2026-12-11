from __future__ import annotations
import hashlib
import logging
import time
from threading import Lock
from pathlib import Path
from typing import Any

from .config import settings

logger = logging.getLogger(__name__)

CATALOG = {
    'koa research paper 1.pdf': {'title': 'Knee osteoarthritis: Current status and research progress in treatment', 'authors': 'Geng et al.', 'year': 2023},
    'koa research paper 2.pdf': {'title': 'Management of Knee Osteoarthritis (KOA) with Integrative Therapy: A Case Report', 'authors': 'Mir et al.', 'year': 2024},
    'koa research paper 3.pdf': {'title': 'Current and emerging therapies for knee osteoarthritis: From conventional approaches to machine learning and stem cell innovations', 'authors': 'Cowman et al.', 'year': 2026},
}

class RAGError(RuntimeError): pass

_RESOURCE_LOCK = Lock()
_RESOURCES = None

def _deps():
    try:
        import chromadb
        import fitz
        from langchain_text_splitters import RecursiveCharacterTextSplitter
        from sentence_transformers import SentenceTransformer
        return chromadb, fitz, RecursiveCharacterTextSplitter, SentenceTransformer
    except ImportError as exc:
        raise RAGError(f'RAG dependencies are not installed: {exc}. Run pip install -r backend/requirements.txt.') from exc

def _hash(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()

def _client_and_collection():
    client, collection, _ = _resources()
    return client, collection

def _resources():
    global _RESOURCES
    if _RESOURCES is None:
        with _RESOURCE_LOCK:
            if _RESOURCES is None:
                started = time.perf_counter()
                chromadb, _, _, SentenceTransformer = _deps()
                Path(settings.chroma_persist_directory).mkdir(parents=True, exist_ok=True)
                client = chromadb.PersistentClient(path=settings.chroma_persist_directory)
                collection = client.get_or_create_collection(name=settings.chroma_collection_name, metadata={'hnsw:space': 'cosine'})
                embedder = SentenceTransformer(settings.embedding_model)
                _RESOURCES = (client, collection, embedder)
                logger.info('RAG resources initialized: embedding_model=%s collection=%s chunks=%s duration_ms=%.1f', settings.embedding_model, settings.chroma_collection_name, collection.count(), (time.perf_counter() - started) * 1000)
    return _RESOURCES

def ingest_documents(documents_dir: str | Path | None = None) -> dict[str, Any]:
    _, fitz, Splitter, _ = _deps()
    source_dir = Path(documents_dir or settings.koa_documents_directory)
    paths = sorted(source_dir.glob('*.pdf'))
    client, collection, embedder = _resources()
    splitter = Splitter(chunk_size=settings.rag_chunk_size, chunk_overlap=settings.rag_chunk_overlap)
    existing = collection.get(include=['metadatas'])
    by_file: dict[str, list[dict]] = {}
    for item_id, metadata in zip(existing.get('ids', []), existing.get('metadatas', [])):
        by_file.setdefault(metadata.get('file_name', ''), []).append({'id': item_id, 'metadata': metadata})
    current_names = {path.name for path in paths}
    removed = [name for name in by_file if name and name not in current_names]
    for name in removed:
        collection.delete(ids=[x['id'] for x in by_file[name]])
    documents_processed = pages_extracted = chunks_created = 0
    errors: list[str] = []
    for path in paths:
        digest = _hash(path)
        old = by_file.get(path.name, [])
        if old and all(x['metadata'].get('doc_hash') == digest for x in old):
            continue
        if old:
            collection.delete(ids=[x['id'] for x in old])
        info = CATALOG.get(path.name, {'title': path.stem, 'authors': 'Not specified in project metadata', 'year': None})
        try:
            pdf = fitz.open(path)
            page_chunks = []
            for page_index, page in enumerate(pdf):
                text = page.get_text('text').strip()
                if not text:
                    errors.append(f'{path.name}: page {page_index + 1} has no extractable text')
                    continue
                pages_extracted += 1
                for chunk_index, chunk in enumerate(splitter.split_text(text)):
                    page_chunks.append((chunk, page_index + 1, chunk_index))
            if page_chunks:
                texts = [x[0] for x in page_chunks]
                vectors = embedder.encode(texts, normalize_embeddings=True).tolist()
                ids = [f'{digest[:16]}-{i}' for i in range(len(texts))]
                metadatas = [{**info, 'file_name': path.name, 'page_number': page, 'chunk_index': index, 'doc_hash': digest} for _, page, index in page_chunks]
                collection.add(ids=ids, documents=texts, embeddings=vectors, metadatas=metadatas)
                chunks_created += len(texts)
            documents_processed += 1
        except Exception as exc:
            errors.append(f'{path.name}: {exc}')
    stats = {'documents_found': len(paths), 'documents_processed': documents_processed, 'pages_extracted': pages_extracted, 'chunks_created': chunks_created, 'removed_documents': removed, 'errors': errors, 'collection_count': collection.count()}
    print(stats)
    return stats

def retrieve(question: str, history: list[dict] | None = None):
    started = time.perf_counter()
    _, collection, embedder = _resources()
    if collection.count() == 0:
        return []
    query = question
    if history:
        recent = [f"{m.get('role')}: {m.get('content')}" for m in history[-4:]]
        query = '\n'.join(recent + [f'user: {question}'])
    encode_started = time.perf_counter()
    query_embedding = embedder.encode(query, normalize_embeddings=True).tolist()
    encode_ms = (time.perf_counter() - encode_started) * 1000
    retrieval_started = time.perf_counter()
    result = collection.query(query_embeddings=[query_embedding], n_results=settings.rag_top_k, include=['documents', 'metadatas', 'distances'])
    retrieval_ms = (time.perf_counter() - retrieval_started) * 1000
    passages = []
    for doc, metadata, distance in zip(result.get('documents', [[]])[0], result.get('metadatas', [[]])[0], result.get('distances', [[]])[0]):
        if distance <= settings.rag_max_distance:
            passages.append({'text': doc, 'metadata': metadata, 'distance': distance})
    logger.info('RAG retrieval timings: query_embedding_ms=%.1f chroma_retrieval_ms=%.1f total_retrieval_ms=%.1f passages=%s', encode_ms, retrieval_ms, (time.perf_counter() - started) * 1000, len(passages))
    return passages

def answer_question(message: str, history: list[dict] | None = None) -> dict[str, Any]:
    if not settings.gemini_api_key:
        raise RAGError('GEMINI_API_KEY is not configured.')
    passages = retrieve(message, history)
    if not passages:
        return {'answer': 'The indexed KOA research documents do not provide sufficient information to answer that question.', 'sources': [], 'has_sufficient_context': False}
    try:
        from google import genai
        client = genai.Client(api_key=settings.gemini_api_key)
        context = '\n\n'.join(f"SOURCE {i+1}\n{p['text']}" for i, p in enumerate(passages))
        prompt = f'''You are a cautious KOA research assistant. Answer only from the supplied passages. If they do not support the answer, say so. Do not provide personal diagnosis or treatment instructions. Distinguish reviews from case reports, and never generalize the Mir et al. case report. Do not invent citations; the application will attach source metadata separately.\n\nPASSAGES:\n{context}\n\nQUESTION:\n{message}'''
        gemini_started = time.perf_counter()
        response = client.models.generate_content(model=settings.gemini_model, contents=prompt)
        logger.info('Gemini generation timing: model=%s duration_ms=%.1f', settings.gemini_model, (time.perf_counter() - gemini_started) * 1000)
        answer = (response.text or '').strip()
        sources = [{**p['metadata'], 'excerpt': p['text'], 'chunk_id': f"{p['metadata']['file_name']}:{p['metadata']['page_number']}:{p['metadata'].get('chunk_index', 0)}"} for p in passages]
        return {'answer': answer, 'sources': sources, 'has_sufficient_context': bool(answer)}
    except Exception as exc:
        raise RAGError(f'Gemini request failed: {exc}') from exc
