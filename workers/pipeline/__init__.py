"""Layer 2 — Decoupled Normalization, Deduplication & Application Ingestion Pipeline."""

from workers.pipeline.classifier import classify_job, classify_sector, extract_skills, infer_work_mode
from workers.pipeline.company_resolver import ResolvedCompany, ResolvedJob, resolve_records
from workers.pipeline.loader import export_to_sql, load_to_supabase

__all__ = [
    "ResolvedCompany",
    "ResolvedJob",
    "classify_job",
    "classify_sector",
    "export_to_sql",
    "extract_skills",
    "infer_work_mode",
    "load_to_supabase",
    "resolve_records",
]
