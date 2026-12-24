# KOA Research Platform

Explore knee osteoarthritis (KOA) progression through an interactive anatomy guide, a 48-month prediction model, and a research assistant that cites passages from indexed papers.

**For research and education only.** Model estimates and assistant responses should not guide diagnosis or treatment.

## Run locally

Use Python 3.11 and Node.js 24 with npm. Start each PowerShell terminal in the repository root. The bundled model works without the raw Osteoarthritis Initiative (OAI) dataset, a Gemini key, or a PDF index.

### Terminal 1 — FastAPI

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --port 8000
```

Open the [interactive API docs](http://127.0.0.1:8000/docs) to try a [sample prediction](backend/README.md#try-a-prediction).

### Terminal 2 — React and Vite

```powershell
Set-Location frontend
npm ci
npm run dev -- --port 5173 --strictPort
```

Open [localhost:5173](http://localhost:5173). The API allows browser requests from localhost and 127.0.0.1 on port 5173. To use a different API host, set `VITE_API_BASE_URL` in `frontend/.env` and restart Vite.

## Explore the platform

| Page | What to try |
| --- | --- |
| [Understanding KOA](http://localhost:5173/understanding-koa) | Explore knee anatomy and Kellgren–Lawrence grading. |
| [Our Research](http://localhost:5173/research) | Follow the workflow from OAI records to participant-grouped evaluation. |
| [Model Insights](http://localhost:5173/model-insights) | Review held-out performance and the confusion matrix. |
| [Prediction](http://localhost:5173/prediction) | Enter six baseline measurements to estimate progression at 48 months. |
| [AI Assistant](http://localhost:5173/assistant) | [Configure Gemini and index the papers](backend/README.md#enable-the-research-assistant) before asking questions. |

## Model and evaluation

The API loads the fitted Candidate A random forest and preprocessing pipeline from `backend/models/candidate_a_womac_rf.joblib`. It predicts progression when the estimated probability is at least 0.5.

The [Model Insights data](frontend/src/modelInsightsData.js) reports 1,436 held-out knee records from 731 participants. ROC AUC was 0.643 and PR AUC was 0.218. At the 0.5 threshold, the model identified 118 of 206 progression cases and produced 418 false positives.

The [research scripts](src/) and [regression reports](reports/results/) cover separate experiments. The regression metrics describe a different task from the classifier served by the API.

## Development checks

Run from the repository root after installing both sets of dependencies.

```powershell
.\.venv\Scripts\python.exe -m pytest -q backend/tests -o pythonpath=backend
npm --prefix frontend run build
```

See the [backend guide](backend/README.md) for request formats and troubleshooting, and the [3D model credits](frontend/public/models/MODEL_CREDITS.md) for asset attribution.
