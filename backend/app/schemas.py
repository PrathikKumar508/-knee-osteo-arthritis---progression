from typing import Literal
from pydantic import BaseModel, Field

class ChatMessage(BaseModel):
    role: Literal['user', 'assistant']
    content: str = Field(min_length=1, max_length=12000)

class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=12000)
    history: list[ChatMessage] = Field(default_factory=list, max_length=12)

class Source(BaseModel):
    title: str
    authors: str
    year: int | None = None
    file_name: str
    page_number: int
    excerpt: str
    chunk_id: str

class ChatResponse(BaseModel):
    answer: str | None = None
    sources: list[Source] = Field(default_factory=list)
    has_sufficient_context: bool = False
    error: str | None = None

class PredictionRequest(BaseModel):
    V00AGE: float = Field(ge=18, le=100, description='Baseline age in years; training range was 45–79')
    P02SEX: int = Field(ge=1, le=2, description='OAI sex code: 1 or 2')
    xrkl_baseline: int = Field(ge=0, le=4)
    joint_space_narrowing: int = Field(ge=0, le=3, description='Baseline JSN grade')
    womac_stiffness: float = Field(ge=0, le=8, description='Baseline WOMAC stiffness score')
    womac_disability: float = Field(ge=0, le=68, description='Baseline WOMAC disability score')

class PredictionBatchRequest(BaseModel):
    inputs: list[PredictionRequest] = Field(min_length=1, max_length=25)

class PredictionResponse(BaseModel):
    probability: float = Field(ge=0, le=1)
    prediction: int = Field(ge=0, le=1)
    classification: str
    threshold: float = Field(ge=0, le=1)
    prediction_horizon_months: int = 48
    contributions: list[dict[str, float | str]] | None = None
