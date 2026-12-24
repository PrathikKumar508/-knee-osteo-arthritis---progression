# KOA Research API

Follow the [local setup guide](../README.md#run-locally) to install dependencies and start FastAPI. Run the commands below from the repository root.

## Try a prediction

Open [POST /api/predictions/random-forest](http://127.0.0.1:8000/docs), select **Try it out**, paste this example and click **Execute**.

```json
{
  "V00AGE": 65,
  "P02SEX": 2,
  "xrkl_baseline": 2,
  "joint_space_narrowing": 1,
  "womac_stiffness": 2,
  "womac_disability": 10
}
```

| Field | Accepted values |
| --- | --- |
| `V00AGE` | Age in years, 18–100. Training ages ranged from 45 to 79. |
| `P02SEX` | OAI sex code 1 or 2 |
| `xrkl_baseline` | Kellgren–Lawrence grade 0–4 |
| `joint_space_narrowing` | Grade 0–3 |
| `womac_stiffness` | WOMAC stiffness score 0–8 |
| `womac_disability` | WOMAC disability score 0–68 |

The response includes the probability, binary prediction, classification label, threshold and prediction horizon in months. Feature contributions are currently `null`.

For a batch, send an object with an `inputs` array of 1–25 records to `POST /api/predictions/random-forest/batch`. Results follow the input order.

## Enable the research assistant

1. Create `backend/.env` if it does not already exist.

   ```powershell
   if (-not (Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
   ```

2. Set `GEMINI_API_KEY` in that file and choose a `GEMINI_MODEL` available to your account. Keep the key on the backend. Gemini receives the question and retrieved excerpts, so avoid sensitive information.
3. Run ingestion from **inside the backend directory**. The example environment resolves `./data/koa_documents` relative to the working directory. Check that the expected PDFs are listed before proceeding. Ingestion removes indexed entries for missing files.

   ```powershell
   Get-ChildItem backend/data/koa_documents/*.pdf
   ```

   ```powershell
   Push-Location backend
   try { ..\.venv\Scripts\python.exe ingest.py } finally { Pop-Location }
   ```

4. Restart FastAPI to load the updated settings. Send a request to `POST /api/assistant/chat` or open the [assistant](http://localhost:5173/assistant).

   ```json
   { "message": "How do the papers define knee osteoarthritis progression?", "history": [] }
   ```

PyMuPDF extracts the text, LangChain splits it into overlapping chunks, and Sentence Transformers embeds them locally. The first run may download the embedding model. Chroma stores the index in `storage/chroma` at the repository root. The backend fixes this path even if `CHROMA_PERSIST_DIRECTORY` is set.

Re-run ingestion after adding, changing or removing PDFs. Chat searches the existing index and returns an answer, source metadata and a `has_sufficient_context` flag. Check that flag before relying on the returned excerpts.

## Troubleshooting

- **API connectivity** — [GET /health](http://127.0.0.1:8000/health) checks that the server responds. Test prediction and chat separately to verify their dependencies.
- **Prediction returns 503** — Check that the bundled model exists and that the active environment uses the scikit-learn version pinned in [requirements.txt](requirements.txt).
- **Chat returns 503** — Read the response's `error` field. Check the Gemini settings and ingestion summary, including page and chunk counts.
- **Request returns 422** — Compare the JSON fields and ranges with the [request schemas](app/schemas.py).
