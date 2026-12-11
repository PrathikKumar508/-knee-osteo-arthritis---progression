"""Target preparation and baseline-only feature extraction for regression."""

from pathlib import Path
from typing import List, Tuple

import pandas as pd

from src.config import config


def prepare_regression_data(df: pd.DataFrame, target_col: str = config.TARGET_COL) -> pd.DataFrame:
    """Keep rows with an observed, in-range percentage target."""
    if target_col not in df.columns:
        raise ValueError(f"Missing required regression target column: {target_col}")
    result = df.copy()
    result[target_col] = pd.to_numeric(result[target_col], errors="coerce")
    result = result[result[target_col].notna()].copy()
    invalid = ~result[target_col].between(0, 100)
    if invalid.any():
        raise ValueError(f"Found {int(invalid.sum())} target values outside the valid 0-100 range")
    return result


def enforce_baseline_features_only(
    df: pd.DataFrame,
    input_features: List[str] = None,
    target_col: str = config.TARGET_COL,
    patient_id_col: str = config.PATIENT_ID_COL,
) -> Tuple[pd.DataFrame, pd.Series, pd.Series]:
    """Extract only configured baseline predictors, target, and patient groups."""
    input_features = list(input_features or config.MODEL_FEATURES)
    missing_cols = [c for c in input_features if c not in df.columns]
    if missing_cols:
        raise ValueError(f"Missing baseline predictor columns: {missing_cols}")
    if target_col not in df.columns:
        raise ValueError(f"Missing target column: {target_col}")
    if patient_id_col not in df.columns:
        raise ValueError(f"Missing grouping column: {patient_id_col}")
    return df[input_features].copy(), df[target_col].copy(), df[patient_id_col].copy()


def save_processed_dataset(df: pd.DataFrame, output_path: Path = None):
    """Save a processed dataset when explicitly requested."""
    output_path = output_path or config.DATASET_PATH
    output_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(output_path, index=False)
    return output_path
