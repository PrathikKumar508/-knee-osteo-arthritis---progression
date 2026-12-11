import logging
import time
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from .rag import RAGError, answer_question
from .prediction import PredictionError, predictor
from .schemas import ChatRequest, ChatResponse, PredictionBatchRequest, PredictionRequest, PredictionResponse

logger = logging.getLogger(__name__)

app = FastAPI(title='KOA Research API')
app.add_middleware(CORSMiddleware, allow_origins=['http://localhost:5173', 'http://127.0.0.1:5173'], allow_credentials=True, allow_methods=['*'], allow_headers=['*'])

@app.get('/health')
def health(): return {'status': 'ok'}

@app.post('/api/assistant/chat', response_model=ChatResponse)
def chat(request: ChatRequest):
    started = time.perf_counter()
    try:
        response = answer_question(request.message.strip(), [m.model_dump() for m in request.history])
        logger.info('Assistant request timing: path=/api/assistant/chat total_ms=%.1f status=200', (time.perf_counter() - started) * 1000)
        return response
    except RAGError as exc:
        logger.info('Assistant request timing: path=/api/assistant/chat total_ms=%.1f status=503', (time.perf_counter() - started) * 1000)
        return JSONResponse(status_code=503, content={'answer': None, 'sources': [], 'has_sufficient_context': False, 'error': str(exc)})
    except Exception as exc:
        logger.info('Assistant request timing: path=/api/assistant/chat total_ms=%.1f status=500', (time.perf_counter() - started) * 1000)
        return JSONResponse(status_code=500, content={'answer': None, 'sources': [], 'has_sufficient_context': False, 'error': f'Unexpected assistant failure: {exc}'})

@app.post('/api/predictions/random-forest', response_model=PredictionResponse)
def random_forest_prediction(request: PredictionRequest):
    try:
        return predictor.predict(request.model_dump())
    except PredictionError as exc:
        return JSONResponse(status_code=503, content={'detail': str(exc)})
    except Exception as exc:
        return JSONResponse(status_code=500, content={'detail': f'Unexpected prediction failure: {exc}'})

@app.post('/api/predictions/random-forest/batch', response_model=list[PredictionResponse])
def random_forest_prediction_batch(request: PredictionBatchRequest):
    try:
        return [predictor.predict(item.model_dump()) for item in request.inputs]
    except PredictionError as exc:
        return JSONResponse(status_code=503, content={'detail': str(exc)})
    except Exception as exc:
        return JSONResponse(status_code=500, content={'detail': f'Unexpected prediction failure: {exc}'})
