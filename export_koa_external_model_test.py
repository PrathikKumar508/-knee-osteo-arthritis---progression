"""Export leakage-free external model-checking CSVs from existing KOA outputs.

This script intentionally does not train models or alter the project's training
pipeline. It joins the existing five-fold out-of-fold predictions to the
original eligible rows using (ID, KOA_SIDE), never by row order.
"""

from __future__ import annotations

import csv
import math
from collections import Counter
from pathlib import Path


ROOT = Path(__file__).resolve().parent
DATASET_PATH = ROOT / "unilateral_koa_baseline.csv"
OOF_PATH = ROOT / "reports" / "results" / "regression_oof_predictions.csv"
RESULTS_DIR = ROOT / "reports" / "results"
OUTPUT_PATH = RESULTS_DIR / "koa_external_model_test.csv"
INPUTS_ONLY_PATH = RESULTS_DIR / "koa_external_model_test_inputs_only.csv"

FEATURES = [
    "V00AGE",
    "V00BMI",
    "V00WOMKP",
    "V00WOMAD",
    "V00WOMST",
    "V00PASE",
    "V00SEX",
    "V00KL",
    "V00INJ",
    "V00SURG",
]
TARGET = "FOLLOWUP_PROGRESSION_PERCENT"
KEY_COLUMNS = ["ID", "KOA_SIDE"]
MODEL_COLUMNS = {
    "DummyRegressor": "dummy_predicted_percent",
    "RandomForestRegressor": "random_forest_predicted_percent",
    "HistGradientBoostingRegressor": "hist_gradient_boosting_predicted_percent",
}


def read_csv(path: Path) -> tuple[list[str], list[dict[str, str]]]:
    if not path.exists():
        raise FileNotFoundError(f"Required file is missing: {path}")
    with path.open("r", newline="", encoding="utf-8-sig") as handle:
        reader = csv.DictReader(handle)
        if reader.fieldnames is None:
            raise ValueError(f"CSV has no header: {path}")
        return list(reader.fieldnames), list(reader)


def require_columns(path: Path, columns: list[str], actual: list[str]) -> None:
    missing = [column for column in columns if column not in actual]
    if missing:
        raise ValueError(f"{path} is missing required columns: {missing}")


def number(value: str, description: str) -> float:
    try:
        parsed = float(value)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"Non-numeric {description}: {value!r}") from exc
    if not math.isfinite(parsed):
        raise ValueError(f"Non-finite {description}: {value!r}")
    return parsed


def row_key(row: dict[str, str]) -> tuple[str, str]:
    key = tuple(row[column].strip() for column in KEY_COLUMNS)
    if any(not value for value in key):
        raise ValueError(f"Blank stable key in row: {row}")
    return key


def stable_row_id(key: tuple[str, str]) -> str:
    return f"{key[0]}_{key[1]}"


def write_csv(path: Path, fieldnames: list[str], rows: list[dict[str, str]]) -> None:
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames, extrasaction="raise")
        writer.writeheader()
        writer.writerows(rows)


def main() -> None:
    dataset_fields, dataset_rows = read_csv(DATASET_PATH)
    require_columns(
        DATASET_PATH,
        KEY_COLUMNS + FEATURES + [TARGET, "V00KL", "FOLLOWUP_KL_COUNT"],
        dataset_fields,
    )

    dataset_keys = [row_key(row) for row in dataset_rows]
    duplicate_dataset_keys = [key for key, count in Counter(dataset_keys).items() if count > 1]
    if duplicate_dataset_keys:
        raise ValueError(f"Duplicate dataset key(s): {duplicate_dataset_keys[:5]}")

    eligible: dict[tuple[str, str], dict[str, str]] = {}
    excluded = {"missing_target": 0, "baseline_kl_4": 0, "no_valid_followup": 0, "target_out_of_range": 0}
    for row in dataset_rows:
        key = row_key(row)
        target_value = row[TARGET].strip()
        if not target_value:
            excluded["missing_target"] += 1
            continue
        target = number(target_value, f"{TARGET} for {key}")
        baseline_kl = number(row["V00KL"], f"V00KL for {key}")
        followup_count = number(row["FOLLOWUP_KL_COUNT"], f"FOLLOWUP_KL_COUNT for {key}")
        if baseline_kl == 4:
            excluded["baseline_kl_4"] += 1
            continue
        if followup_count <= 0:
            excluded["no_valid_followup"] += 1
            continue
        if not 0 <= target <= 100:
            excluded["target_out_of_range"] += 1
            continue
        eligible[key] = row

    oof_fields, oof_rows = read_csv(OOF_PATH)
    require_columns(
        OOF_PATH,
        KEY_COLUMNS + ["actual_progression_percent", "predicted_progression_percent", "model", "fold"],
        oof_fields,
    )

    predictions: dict[tuple[tuple[str, str], str], float] = {}
    oof_actuals: dict[tuple[tuple[str, str], str], float] = {}
    for row in oof_rows:
        key = row_key(row)
        model = row["model"].strip()
        if model not in MODEL_COLUMNS:
            raise ValueError(f"Unexpected model in OOF file: {model!r}")
        composite_key = (key, model)
        if composite_key in predictions:
            raise ValueError(f"Duplicate OOF key/model: {composite_key}")
        predictions[composite_key] = number(row["predicted_progression_percent"], f"OOF prediction for {composite_key}")
        oof_actuals[composite_key] = number(row["actual_progression_percent"], f"OOF actual for {composite_key}")

    expected_composites = {(key, model) for key in eligible for model in MODEL_COLUMNS}
    actual_composites = set(predictions)
    missing = expected_composites - actual_composites
    extra = actual_composites - expected_composites
    if missing or extra:
        raise ValueError(f"OOF mapping mismatch; missing={len(missing)}, extra={len(extra)}")

    full_fields = ["row_id"] + KEY_COLUMNS + FEATURES + [
        "actual_progression_percent",
        *MODEL_COLUMNS.values(),
        "dummy_absolute_error",
        "random_forest_absolute_error",
        "hist_gradient_boosting_absolute_error",
    ]
    inputs_fields = ["row_id"] + KEY_COLUMNS + FEATURES
    full_rows: list[dict[str, str]] = []
    inputs_rows: list[dict[str, str]] = []
    for key, row in eligible.items():
        target = number(row[TARGET], f"{TARGET} for {key}")
        output = {"row_id": stable_row_id(key), "ID": key[0], "KOA_SIDE": key[1]}
        output.update({feature: row[feature] for feature in FEATURES})
        output["actual_progression_percent"] = str(target)
        predictions_for_row: dict[str, float] = {}
        for model, column in MODEL_COLUMNS.items():
            composite_key = (key, model)
            prediction = predictions[composite_key]
            if not 0 <= prediction <= 100:
                raise ValueError(f"OOF prediction outside 0-100 for {composite_key}: {prediction}")
            if not math.isclose(oof_actuals[composite_key], target, rel_tol=0, abs_tol=1e-9):
                raise ValueError(f"OOF actual does not match source target for {composite_key}")
            predictions_for_row[column] = prediction
            output[column] = str(prediction)
        output["dummy_absolute_error"] = str(abs(predictions_for_row["dummy_predicted_percent"] - target))
        output["random_forest_absolute_error"] = str(abs(predictions_for_row["random_forest_predicted_percent"] - target))
        output["hist_gradient_boosting_absolute_error"] = str(
            abs(predictions_for_row["hist_gradient_boosting_predicted_percent"] - target)
        )
        full_rows.append(output)
        inputs_rows.append({field: output[field] for field in inputs_fields})

    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    write_csv(OUTPUT_PATH, full_fields, full_rows)
    write_csv(INPUTS_ONLY_PATH, inputs_fields, inputs_rows)

    print(f"FULL_OUTPUT: {OUTPUT_PATH}")
    print(f"INPUTS_ONLY_OUTPUT: {INPUTS_ONLY_PATH}")
    print(f"ROW_COUNT: {len(full_rows)}")
    print(f"FULL_COLUMNS: {full_fields}")
    print(f"INPUTS_ONLY_COLUMNS: {inputs_fields}")
    print(f"EXCLUDED_ROWS: {excluded}")
    print("SAMPLE_ROWS:")
    for sample in full_rows[:3]:
        print(sample)


if __name__ == "__main__":
    main()
