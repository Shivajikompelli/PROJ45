"""Role, sector, work-mode, and skill classifier for Layer 2 (`workers/pipeline/`)."""

from __future__ import annotations

import re
from typing import Literal

from workers.ingest_ats import classify_job, extract_skills, infer_work_mode

SectorType = Literal["IT", "Non-IT"]

NON_IT_KEYWORDS_RE = re.compile(
    r"\b(pharma|biopharma|biotech|clinical|laboratory|hospital|healthcare|medical|"
    r"automotive|aerospace|defense|avionics|manufacturing|mechanical|civil|electrical|"
    r"powertrain|energy|oil\s*&?\s*gas|chemical|construction|infrastructure|real\s+estate|"
    r"steel|textile|logistics|supply\s+chain|retail\s+store|bpo|voice\s+process|operations\s+center)\b",
    re.IGNORECASE,
)


def classify_sector(
    company_name: str,
    industry: str = "",
    sample_titles: list[str] | None = None,
    hint: str | None = None,
) -> SectorType:
    if hint in ("IT", "Non-IT"):
        return hint  # type: ignore[return-value]
    blob = " ".join([company_name, industry, *(sample_titles or [])[:5]])
    if NON_IT_KEYWORDS_RE.search(blob):
        return "Non-IT"
    return "IT"


__all__ = [
    "SectorType",
    "classify_job",
    "classify_sector",
    "extract_skills",
    "infer_work_mode",
]
