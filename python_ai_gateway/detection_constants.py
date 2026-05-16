"""Python-side loader for the SINGLE SOURCE OF TRUTH detection constants.

Reads OdontoX/shared/detection-constants.json at module import and fails
fast if the file is missing or malformed. The backend (Node) and the
frontend (TypeScript) load the same JSON — there is NO redefinition of the
confidence threshold or palette anywhere else in the codebase.
"""

from __future__ import annotations

import json
from pathlib import Path

# Walk up from this file to the repository root, then into OdontoX/shared/.
#   python_ai_gateway/detection_constants.py
#   python_ai_gateway/..
#   <repo>/OdontoX/shared/detection-constants.json
_SHARED_JSON_PATH = (
    Path(__file__).resolve().parent.parent
    / "OdontoX"
    / "shared"
    / "detection-constants.json"
)


def _load() -> dict:
    if not _SHARED_JSON_PATH.exists():
        raise RuntimeError(
            f"[detection-constants] Shared JSON not found at {_SHARED_JSON_PATH}. "
            "This file is the single source of truth and must be present."
        )
    with _SHARED_JSON_PATH.open("r", encoding="utf-8") as fh:
        return json.load(fh)


_data = _load()

MIN_DETECTION_CONFIDENCE: float = float(_data["MIN_DETECTION_CONFIDENCE"])
if MIN_DETECTION_CONFIDENCE < 0:
    raise RuntimeError("MIN_DETECTION_CONFIDENCE must be non-negative")

ALLOWED_MASK_SOURCES: frozenset[str] = frozenset(
    str(s) for s in _data.get("ALLOWED_MASK_SOURCES", [])
)
if not ALLOWED_MASK_SOURCES:
    raise RuntimeError("ALLOWED_MASK_SOURCES must be a non-empty list")

DETECTION_PALETTE: tuple[str, ...] = tuple(str(c) for c in _data.get("DETECTION_PALETTE", []))
if not DETECTION_PALETTE:
    raise RuntimeError("DETECTION_PALETTE must be a non-empty list")

MIN_POLYGON_VERTICES: int = int(_data.get("MIN_POLYGON_VERTICES", 3))
if MIN_POLYGON_VERTICES < 3:
    raise RuntimeError("MIN_POLYGON_VERTICES must be >= 3")


# Canonical mask-source label used by the AI gateway when the YOLO result
# carries a real segmentation polygon. Consumers compare against
# ALLOWED_MASK_SOURCES; rendering layers drop everything that doesn't match.
REAL_SEGMENTATION = "real_segmentation"
if REAL_SEGMENTATION not in ALLOWED_MASK_SOURCES:
    raise RuntimeError(
        f'Shared constants are missing "{REAL_SEGMENTATION}" in ALLOWED_MASK_SOURCES'
    )
