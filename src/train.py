"""Train and evaluate leakage-free regression models for progression percentage."""

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.dummy import DummyRegressor
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import Pipeline

from src.config import config
from src.data_preprocessing import build_preprocessing_pipeline
from src.evaluate import compute_regression_metrics
from src.feature_engineering import enforce_baseline_features_only, prepare_regression_data


FOLLOWUP_COLUMNS = ["V01KL", "V03KL", "V05KL", "V06KL", "V08KL", "V10KL", "V12KL"]
REQUIRED_COLUMNS = [
    config.PATIENT_ID_COL,
    "KOA_SIDE",
    *config.MODEL_FEATURES,
    config.TARGET_COL,
    "FOLLOWUP_KL_COUNT",
    *FOLLOWUP_COLUMNS,
]


def validate_dataset(df: pd.DataFrame) -> dict:
    """Validate source rows and return auditable counts without imputing targets."""
    missing_columns = [c for c in REQUIRED_COLUMNS if c not in df.columns]
    if missing_columns:
        raise ValueError(f"Dataset is missing required columns: {missing_columns}")

    target = pd.to_numeric(df[config.TARGET_COL], errors="coerce")
    baseline_kl = pd.to_numeric(df["V00KL"], errors="coerce")
    followup_count = pd.to_numeric(df["FOLLOWUP_KL_COUNT"], errors="coerce")
    target_missing = target.isna()
    baseline_kl4 = baseline_kl.eq(4)
    no_valid_followup = followup_count.fillna(0).le(0)
    invalid_target = target.notna() & ~target.between(0, 100)
    duplicate_patient_rows = int(df.duplicated(config.PATIENT_ID_COL).sum())
    duplicate_knee_rows = int(df.duplicated([config.PATIENT_ID_COL, "KOA_SIDE"]).sum())

    if duplicate_patient_rows or duplicate_knee_rows:
        raise ValueError(
            f"Duplicate rows detected: patient={duplicate_patient_rows}, "
            f"patient/knee={duplicate_knee_rows}"
        )
    if invalid_target.any():
        raise ValueError(f"Found {int(invalid_target.sum())} target values outside 0-100")

    eligible = target.notna() & baseline_kl.ne(4) & ~no_valid_followup
    missing_target_other = target_missing & ~baseline_kl4 & ~no_valid_followup
    summary = {
        "dataset_path": str(config.DATASET_PATH),
        "raw_rows": int(len(df)),
        "raw_columns": int(len(df.columns)),
        "unique_patients": int(df[config.PATIENT_ID_COL].nunique()),
        "duplicate_patient_rows": duplicate_patient_rows,
        "duplicate_patient_knee_rows": duplicate_knee_rows,
        "missing_target_rows": int(target_missing.sum()),
        "baseline_kl4_rows": int(baseline_kl4.sum()),
        "baseline_kl4_target_missing_rows": int((baseline_kl4 & target_missing).sum()),
        "no_valid_followup_rows": int(no_valid_followup.sum()),
        "missing_target_other_rows": int(missing_target_other.sum()),
        "invalid_target_rows": int(invalid_target.sum()),
        "eligible_rows": int(eligible.sum()),
        "excluded_rows": int((~eligible).sum()),
        "valid_followup_count_distribution": {
            str(k): int(v) for k, v in followup_count.fillna(0).astype(int).value_counts().sort_index().items()
        },
        "target_distribution": {
            str(k): int(v) for k, v in target.dropna().round(2).value_counts().sort_index().items()
        },
        "predictor_missing_counts": {
            c: int(df[c].isna().sum()) for c in config.MODEL_FEATURES if df[c].isna().any()
        },
    }
    return summary


def model_factories():
    return {
        "DummyRegressor": lambda: DummyRegressor(strategy="mean"),
        "RandomForestRegressor": lambda: RandomForestRegressor(
            n_estimators=300,
            max_depth=6,
            min_samples_leaf=5,
            random_state=config.RANDOM_STATE,
            n_jobs=-1,
        ),
        "HistGradientBoostingRegressor": lambda: HistGradientBoostingRegressor(
            max_iter=200,
            learning_rate=0.05,
            max_leaf_nodes=15,
            l2_regularization=1.0,
            random_state=config.RANDOM_STATE,
        ),
    }


def run_pipeline() -> dict:
    if not config.DATASET_PATH.exists():
        raise FileNotFoundError(
            f"Real extracted dataset not found: {config.DATASET_PATH}. "
            "Run extract_unilateral_koa.py first. No synthetic fallback is used."
        )

    raw = pd.read_csv(config.DATASET_PATH)
    validation = validate_dataset(raw)
    eligible = prepare_regression_data(raw)
    eligible = eligible[
        pd.to_numeric(eligible["V00KL"], errors="coerce").ne(4)
        & pd.to_numeric(eligible["FOLLOWUP_KL_COUNT"], errors="coerce").gt(0)
    ].copy()
    X, y, groups = enforce_baseline_features_only(eligible)

    if groups.nunique() < 5:
        raise ValueError("At least five unique patients are required for GroupKFold")

    preprocessor = lambda: build_preprocessing_pipeline(
        num_features=config.NUMERICAL_FEATURES,
        cat_features=config.CATEGORICAL_FEATURES,
    )
    factories = model_factories()
    cv = GroupKFold(n_splits=5)
    fold_metrics = []
    oof_predictions = []

    for model_name, factory in factories.items():
        for fold, (train_idx, test_idx) in enumerate(cv.split(X, y, groups), start=1):
            pipeline = Pipeline([
                ("preprocess", preprocessor()),
                ("model", factory()),
            ])
            pipeline.fit(X.iloc[train_idx], y.iloc[train_idx])
            predictions = np.clip(pipeline.predict(X.iloc[test_idx]), 0, 100)
            metrics = compute_regression_metrics(y.iloc[test_idx], predictions)
            fold_metrics.append({
                "model": model_name,
                "fold": fold,
                "n_train": len(train_idx),
                "n_test": len(test_idx),
                **metrics,
            })
            for row_idx, actual, predicted in zip(test_idx, y.iloc[test_idx], predictions):
                oof_predictions.append({
                    "ID": eligible.iloc[row_idx]["ID"],
                    "KOA_SIDE": eligible.iloc[row_idx]["KOA_SIDE"],
                    "actual_progression_percent": float(actual),
                    "predicted_progression_percent": float(predicted),
                    "model": model_name,
                    "fold": fold,
                })

    fold_df = pd.DataFrame(fold_metrics)
    summary_df = (
        fold_df.groupby("model")[["MAE", "RMSE", "R2"]]
        .agg(["mean", "std"])
        .reset_index()
    )
    summary_df.columns = [
        "model",
        *[f"{metric}_{stat}" for metric, stat in summary_df.columns[1:]],
    ]

    config.RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    fold_path = config.RESULTS_DIR / "regression_fold_metrics.csv"
    summary_path = config.RESULTS_DIR / "regression_metrics_summary.csv"
    oof_path = config.RESULTS_DIR / "regression_oof_predictions.csv"
    validation_path = config.RESULTS_DIR / "regression_data_validation.json"
    metadata_path = config.RESULTS_DIR / "regression_run_metadata.json"
    fold_df.to_csv(fold_path, index=False)
    summary_df.to_csv(summary_path, index=False)
    pd.DataFrame(oof_predictions).to_csv(oof_path, index=False)
    validation_path.write_text(json.dumps(validation, indent=2), encoding="utf-8")
    metadata = {
        "dataset_path": str(config.DATASET_PATH),
        "target": config.TARGET_COL,
        "features": config.MODEL_FEATURES,
        "models": list(factories),
        "cv": "GroupKFold(n_splits=5)",
        "prediction_clip": [0, 100],
        "eligible_rows_used": int(len(eligible)),
        "unique_patients_used": int(groups.nunique()),
        "outputs": {
            "fold_metrics": str(fold_path),
            "aggregate_metrics": str(summary_path),
            "oof_predictions": str(oof_path),
            "validation": str(validation_path),
        },
    }
    metadata_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    return metadata


if __name__ == "__main__":
    result = run_pipeline()
    print(json.dumps(result, indent=2))
