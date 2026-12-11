"""Regression evaluation helpers for percentage progression prediction."""

from typing import Dict

import numpy as np
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score


def compute_regression_metrics(y_true, predictions) -> Dict[str, float]:
    """Compute metrics after bounding predicted percentages to 0-100."""
    y_true = np.asarray(y_true, dtype=float)
    predictions = np.clip(np.asarray(predictions, dtype=float), 0, 100)
    return {
        "MAE": float(mean_absolute_error(y_true, predictions)),
        "RMSE": float(mean_squared_error(y_true, predictions) ** 0.5),
        "R2": float(r2_score(y_true, predictions)),
    }
