# KOA Normal RAG backend

This backend uses PyMuPDF extraction, LangChain recursive chunking, local Sentence Transformers embeddings, persistent ChromaDB similarity search, and Gemini generation. It intentionally does not use BM25, hybrid retrieval, reranking, or knowledge graphs.

## Setup

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
Copy-Item backend/.env.example backend/.env
```

Set `GEMINI_API_KEY` in `backend/.env`. The three source PDFs already belong in `backend/data/koa_documents/`.

## Ingest documents

Run from the repository root:

```powershell
python backend/ingest.py
```

Ingestion is separate from chat. It detects unchanged, changed, newly added, and removed PDFs and prints document/page/chunk/error statistics.

## Run API and frontend

```powershell
uvicorn app.main:app --app-dir backend --reload --port 8000
cd frontend
npm run dev
```

The React assistant calls `http://127.0.0.1:8000/api/assistant/chat` by default. Set `VITE_API_BASE_URL` when the API is hosted elsewhere. Gemini keys never enter the frontend.
