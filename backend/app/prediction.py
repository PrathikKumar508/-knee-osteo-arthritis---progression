from pathlib import Path
from typing import Any

import joblib
import pandas as pd


MODEL_PATH = Path(__file__).resolve().parents[1] / 'models' / 'candidate_a_womac_rf.joblib'
EXPECTED_FEATURES = ['V00AGE', 'P02SEX', 'xrkl_baseline', 'joint_space_narrowing', 'womac_stiffness', 'womac_disability']


class PredictionError(RuntimeError):
    pass


class RandomForestPredictor:
    """Loads the serialized RF pipeline once and serves validated predictions."""

    def __init__(self, model_path: Path = MODEL_PATH):
        self.model_path = model_path
        self.model: Any | None = None
        self.threshold: float | None = None
        self.features: list[str] = []
        self.load_error: str | None = None
        try:
            loaded = joblib.load(model_path)
            if not hasattr(loaded, 'predict_proba'):
                raise ValueError('serialized artifact must be a fitted pipeline with predict_proba')
            if not hasattr(loaded, 'feature_names_in_') or list(loaded.feature_names_in_) != EXPECTED_FEATURES:
                raise ValueError(f"unexpected feature order: {getattr(loaded, 'feature_names_in_', None)}")
            if not hasattr(loaded, 'named_steps') or 'preprocessor' not in loaded.named_steps:
                raise ValueError('serialized artifact does not contain the expected preprocessing pipeline')
            if not hasattr(loaded, 'predict_proba'):
                raise ValueError('serialized model does not provide predict_proba')
            self.model = loaded
            self.threshold = 0.5
            self.features = list(EXPECTED_FEATURES)
        except Exception as exc:
            self.load_error = f'Unable to load progression model: {exc}'

    @property
    def ready(self) -> bool:
        return self.model is not None and self.threshold is not None and not self.load_error

    def predict(self, values: dict[str, float]) -> dict[str, float | int | str]:
        if not self.ready:
            raise PredictionError(self.load_error or 'Progression model is unavailable')
        try:
            frame = pd.DataFrame([values], columns=self.features)
            probability = float(self.model.predict_proba(frame)[0][1])
            prediction = int(probability >= self.threshold)
            return {
                'probability': probability,
                'prediction': prediction,
                'classification': 'Progression predicted' if prediction else 'No progression predicted',
                'threshold': self.threshold,
                'prediction_horizon_months': 48,
                'contributions': None,
            }
        except Exception as exc:
            raise PredictionError(f'Prediction failed: {exc}') from exc


predictor = RandomForestPredictor()
