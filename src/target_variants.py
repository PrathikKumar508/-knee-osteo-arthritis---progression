"""Deprecated legacy entry point.

The project target is now continuous FOLLOWUP_PROGRESSION_PERCENT. The former
binary target-variant sensitivity analysis is intentionally disabled.
"""


if __name__ == "__main__":
    raise SystemExit(
        "target_variants.py is retired: use `python -m src.train` for "
        "percentage regression evaluation."
    )
