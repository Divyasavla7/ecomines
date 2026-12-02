
from pathlib import Path

import pandas as pd


BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR.parent / "DATA"

SUPPORTED_EXTENSIONS = {".csv", ".xlsx", ".xls"}


def discover_datasets():
    """Find supported datasets under the project's DATA directory."""
    if not DATA_DIR.exists():
        return []

    datasets = []

    for path in sorted(DATA_DIR.rglob("*")):
        if not path.is_file():
            continue

        if path.suffix.lower() not in SUPPORTED_EXTENSIONS:
            continue

        datasets.append({
            "name": path.name,
            "path": path.relative_to(DATA_DIR).as_posix(),
            "type": path.suffix.lower().lstrip("."),
            "size_bytes": path.stat().st_size,
        })

    return datasets


def load_dataset(relative_path: str) -> pd.DataFrame:
    """Load a dataset only if it is inside the DATA directory."""
    root = DATA_DIR.resolve()
    path = (root / relative_path).resolve()

    if not path.is_relative_to(root):
        raise ValueError("Invalid dataset path")

    if not path.is_file():
        raise FileNotFoundError("Dataset not found")

    if path.suffix.lower() not in SUPPORTED_EXTENSIONS:
        raise ValueError("Unsupported file type")

    if path.suffix.lower() == ".csv":
        return pd.read_csv(path)

    if path.suffix.lower() == ".xlsx":
        return pd.read_excel(path, engine="openpyxl")

    return pd.read_excel(path, engine="xlrd")



def preview_dataset(relative_path: str, limit: int = 10) -> dict:
    """Return a preview and data-quality summary for the full dataset."""
    frame = load_dataset(relative_path)
    preview = frame.head(limit)

    missing = frame.isna().sum()

    numeric_summary = {}
    numeric_frame = frame.select_dtypes(include="number")

    for column in numeric_frame.columns:
        numeric_summary[str(column)] = {
            "min": (
                float(numeric_frame[column].min())
                if numeric_frame[column].notna().any()
                else None
            ),
            "max": (
                float(numeric_frame[column].max())
                if numeric_frame[column].notna().any()
                else None
            ),
            "mean": (
                float(numeric_frame[column].mean())
                if numeric_frame[column].notna().any()
                else None
            ),
        }

    return {
        "columns": [str(column) for column in frame.columns],
        "total_rows": int(len(frame)),
        "row_count_previewed": int(len(preview)),
        "rows": preview.astype(object).where(
            preview.notna(), None
        ).to_dict(orient="records"),
        "missing_values": {
            str(column): int(missing[column])
            for column in frame.columns
        },
        "missing_percent": {
            str(column): round(
                float(missing[column] / len(frame) * 100), 2
            ) if len(frame) else 0
            for column in frame.columns
        },
        "numeric_summary": numeric_summary,
    }
