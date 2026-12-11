import csv
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CLINICAL = ROOT / "data" / "AllClinical00.txt"
ENROLLEES = ROOT / "data" / "Enrollees.txt"
XR = ROOT / "data" / "X-Ray Image Assessments_ASCII" / "XR Knee Semi-Quant" / "KXR_SQ_BU00.txt"
OUT = ROOT / "unilateral_koa_baseline.csv"
FOLLOWUPS = {
    "V01KL": "kxr_sq_bu01.txt",
    "V03KL": "kxr_sq_bu03.txt",
    "V05KL": "kxr_sq_bu05.txt",
    "V06KL": "KXR_SQ_BU06.txt",
    "V08KL": "KXR_SQ_BU08.txt",
    "V10KL": "KXR_SQ_BU10.txt",
    "V12KL": "KXR_SQ_BU12.txt",
}


def coded_value(value):
    if value is None:
        return None
    match = re.match(r"\s*([0-9]+(?:\.[0-9]+)?)\s*:", value)
    if match:
        number = match.group(1)
        return int(float(number)) if "." not in number else float(number)
    stripped = value.strip()
    if not stripped or stripped.startswith("."):
        return None
    try:
        return float(stripped) if "." in stripped else int(stripped)
    except ValueError:
        return None


def load_pipe(path):
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle, delimiter="|"))


def load_followup_kl(filename, visit_column):
    path = next(p for p in XR.parent.iterdir() if p.name.lower() == filename.lower())
    rows = load_pipe(path)
    header = rows[0].keys() if rows else []
    side_col = next(c for c in header if c.upper() == "SIDE")
    id_col = next(c for c in header if c.upper() == "ID")
    read_col = next((c for c in header if c.upper() == "READPRJ"), None)
    source_kl = visit_column[:3] + "XRKL"
    kl_col = next(c for c in header if c.upper() == source_kl.upper())
    selected = {}
    for row in rows:
        side = coded_value(row.get(side_col))
        if side not in (1, 2):
            continue
        key = (row[id_col], side)
        priority = 0 if read_col and str(row.get(read_col, "")).strip() == "15" else 1
        if key not in selected or priority < selected[key][0]:
            selected[key] = (priority, coded_value(row.get(kl_col)))
    return {key: value for key, (_, value) in selected.items()}


clinical = {row["ID"]: row for row in load_pipe(CLINICAL)}
enrollees = {row["ID"]: row for row in load_pipe(ENROLLEES)}
xr_rows = load_pipe(XR)

# Prefer the primary baseline read (READPRJ 15). If it is unavailable for a
# side, retain the first baseline record for that side.
by_side = {}
for row in xr_rows:
    side = coded_value(row.get("SIDE"))
    if side not in (1, 2):
        continue
    key = (row["ID"], side)
    priority = 0 if str(row.get("READPRJ", "")).strip() == "15" else 1
    if key not in by_side or priority < by_side[key][0]:
        by_side[key] = (priority, row)

side_records = {}
for (subject_id, side), (_, row) in by_side.items():
    side_records.setdefault(subject_id, {})[side] = row

followup_values = {
    visit: load_followup_kl(filename, visit)
    for visit, filename in FOLLOWUPS.items()
}

output_rows = []
for subject_id, sides in side_records.items():
    if subject_id not in clinical or 1 not in sides or 2 not in sides:
        continue
    right_kl = coded_value(sides[1].get("V00XRKL"))
    left_kl = coded_value(sides[2].get("V00XRKL"))
    if right_kl is None or left_kl is None:
        continue
    right_koa = right_kl >= 2
    left_koa = left_kl >= 2
    if right_koa == left_koa:
        continue

    affected_side = 1 if right_koa else 2
    side_name = "Right" if affected_side == 1 else "Left"
    suffix = "R" if affected_side == 1 else "L"
    row = clinical[subject_id]
    enrollee = enrollees.get(subject_id, {})
    knee = sides[affected_side]
    followup_kls = {
        visit: followup_values[visit].get((subject_id, affected_side))
        for visit in FOLLOWUPS
    }
    baseline_kl = right_kl if affected_side == 1 else left_kl
    observed = [value for value in followup_kls.values() if value is not None]
    progressed = (
        sum(value - baseline_kl >= 1 for value in observed)
        if baseline_kl < 4 else None
    )
    progression_percent = (
        round(100 * progressed / len(observed), 2)
        if progressed is not None and observed else None
    )
    output_row = {
        "ID": subject_id,
        "KOA_SIDE": side_name,
        "V00AGE": coded_value(row.get("V00AGE")),
        "V00BMI": coded_value(row.get("P01BMI")),
        "V00PASE": coded_value(row.get("V00PASE")),
        "V00SEX": coded_value(enrollee.get("P02SEX")),
        "V00WOMKP": coded_value(row.get(f"V00WOMKP{suffix}")),
        "V00WOMAD": coded_value(row.get(f"V00WOMADL{suffix}" if suffix == "L" else f"V00WOMADL{suffix}")),
        "V00WOMST": coded_value(row.get(f"V00WOMSTF{suffix}")),
        "V00KL": coded_value(knee.get("V00XRKL")),
        "V00INJ": coded_value(row.get(f"P01INJ{suffix}")),
        "V00SURG": coded_value(row.get(f"P01KSURGR" if suffix == "R" else "P01KSURGL")),
        **followup_kls,
        "FOLLOWUP_KL_COUNT": len(observed),
        "FOLLOWUP_PROGRESSION_COUNT": progressed,
        "FOLLOWUP_PROGRESSION_PERCENT": progression_percent,
    }
    output_rows.append(output_row)

output_rows.sort(key=lambda record: int(record["ID"]))
fields = ["ID", "KOA_SIDE", "V00AGE", "V00BMI", "V00PASE", "V00SEX", "V00WOMKP", "V00WOMAD", "V00WOMST", "V00KL", "V00INJ", "V00SURG", *FOLLOWUPS.keys(), "FOLLOWUP_KL_COUNT", "FOLLOWUP_PROGRESSION_COUNT", "FOLLOWUP_PROGRESSION_PERCENT"]
with OUT.open("w", encoding="utf-8", newline="") as handle:
    writer = csv.DictWriter(handle, fieldnames=fields)
    writer.writeheader()
    writer.writerows(output_rows)

print(f"rows={len(output_rows)}")
print(f"output={OUT}")
