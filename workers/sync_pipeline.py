"""Layer 3 — HireRadar Multi-Source Ingestion Orchestrator.

Runs any selected Layer 1 API handlers (`adzuna`, `jsearch`, `workday`, `ats`),
passes their standardized `RawJobRecord[]` output into the decoupled Layer 2
pipeline (`resolve_records`), and loads into Supabase or exports SQL.

Examples:
  python3 -m workers.sync_pipeline --city Hyderabad --sources ats,workday,adzuna,jsearch --dry-run
  python3 -m workers.sync_pipeline --city Hyderabad --sources ats,workday,adzuna,jsearch --export-sql supabase/live_hyderabad_sync.sql
  python3 -m workers.sync_pipeline --city Hyderabad --sources ats,workday,adzuna,jsearch --replace
"""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import Optional

from workers.config import configure_logging
from workers.handlers import HANDLER_REGISTRY, RawJobRecord
from workers.pipeline import export_to_sql, load_to_supabase, resolve_records


def run_pipeline(
    city: str = "Hyderabad",
    sources: Optional[list[str]] = None,
    max_pages: int = 2,
    dry_run: bool = False,
    replace_existing: bool = False,
    export_sql_path: Optional[Path] = None,
    with_events: bool = False,
) -> dict[str, int]:
    logger = configure_logging()
    selected = sources or ["ats", "workday", "amazon", "oracle_hcm", "adzuna", "jsearch"]

    raw_records: list[RawJobRecord] = []
    handler_counts: dict[str, int] = {}

    # Layer 1: Execute every requested API handler (fetch-only)
    for src in selected:
        handler_cls = HANDLER_REGISTRY.get(src)
        if not handler_cls:
            logger.warning("Unknown source handler '%s' (available: %s)", src, ", ".join(HANDLER_REGISTRY))
            continue

        handler = handler_cls()
        if not handler.is_configured():
            logger.info("Handler '%s' skipped (credentials not configured)", src)
            handler_counts[src] = 0
            continue

        fetched = handler.fetch(city=city, max_pages=max_pages)
        handler_counts[src] = len(fetched)
        raw_records.extend(fetched)

    # Layer 2: Normalize, resolve companies/hubs, classify roles, deduplicate
    resolved_companies = resolve_records(raw_records)
    total_jobs = sum(len(c.jobs) for c in resolved_companies)

    live_events = []
    if with_events:
        from workers.ingest_events import run as run_events

        live_events = run_events(dry_run=True, limit=25)

    logger.info(
        "Pipeline summary for %s | raw=%d -> resolved_companies=%d, unique_jobs=%d, events=%d | by_handler=%s",
        city,
        len(raw_records),
        len(resolved_companies),
        total_jobs,
        len(live_events),
        handler_counts,
    )

    if export_sql_path is not None:
        stats = export_to_sql(
            resolved_companies,
            output_path=export_sql_path,
            replace_existing=replace_existing,
            events=live_events,
        )
        logger.info(
            "Exported SQL to %s (%d companies, %d jobs, %d events)",
            export_sql_path,
            stats["companies"],
            stats["jobs"],
            stats.get("events", 0),
        )
        return stats

    if dry_run:
        logger.info("Dry-run complete (no database writes performed).")
        return {"companies": len(resolved_companies), "jobs": total_jobs, "events": len(live_events)}

    stats = load_to_supabase(resolved_companies, replace_existing=replace_existing)
    logger.info("Loaded into Supabase: %d companies, %d jobs", stats["companies"], stats["jobs"])
    return stats


def run_multi_city_pipeline(
    cities: list[str],
    sources: Optional[list[str]] = None,
    max_pages: int = 2,
    dry_run: bool = False,
    replace_existing: bool = False,
    export_sql_path: Optional[Path] = None,
    with_events: bool = False,
) -> dict[str, int]:
    """Run the 3-layer ingestion pipeline across multiple cities in sequence."""
    logger = configure_logging()
    totals = {"companies": 0, "jobs": 0, "events": 0}
    for idx, city in enumerate(cities):
        logger.info("=== [%d/%d] Syncing city: %s ===", idx + 1, len(cities), city)
        stats = run_pipeline(
            city=city,
            sources=sources,
            max_pages=max_pages,
            dry_run=dry_run,
            replace_existing=(replace_existing and idx == 0),
            export_sql_path=(export_sql_path if len(cities) == 1 else None),
            with_events=(with_events and idx == 0),
        )
        totals["companies"] += stats.get("companies", 0)
        totals["jobs"] += stats.get("jobs", 0)
        totals["events"] += stats.get("events", 0)
    logger.info(
        "Multi-city sync complete (%s) | total_companies=%d, total_jobs=%d, events=%d",
        ", ".join(cities),
        totals["companies"],
        totals["jobs"],
        totals["events"],
    )
    return totals


def main() -> None:
    parser = argparse.ArgumentParser(description="HireRadar 3-layer multi-source job ingestion pipeline.")
    parser.add_argument("--city", type=str, default="Hyderabad", help="Single target city (e.g. Hyderabad)")
    parser.add_argument(
        "--cities",
        type=str,
        default=None,
        help="Comma-separated list of cities (overrides --city, e.g. Hyderabad,Bengaluru,Pune,Chennai,NCR,Mumbai)",
    )
    parser.add_argument(
        "--sources",
        type=str,
        default="ats,workday,amazon,oracle_hcm,adzuna,jooble,linkedin_guest",
        help="Comma-separated handlers: ats,workday,amazon,oracle_hcm,adzuna,jooble,linkedin_guest",
    )
    parser.add_argument("--max-pages", type=int, default=2, help="Max pages per aggregator query")
    parser.add_argument("--dry-run", action="store_true", help="Fetch and resolve without writing to Supabase")
    parser.add_argument("--replace", action="store_true", help="Refresh active jobs while preserving directory companies")
    parser.add_argument("--with-events", action="store_true", help="Also ingest live hackathon/campus drive feeds")
    parser.add_argument(
        "--export-sql",
        type=Path,
        default=None,
        help="Write resolved output as an idempotent SQL file (e.g. supabase/live_hyderabad_sync.sql)",
    )
    args = parser.parse_args()
    source_list = [s.strip().lower() for s in args.sources.split(",") if s.strip()]
    if args.cities:
        city_list = [c.strip() for c in args.cities.split(",") if c.strip()]
        run_multi_city_pipeline(
            cities=city_list,
            sources=source_list,
            max_pages=args.max_pages,
            dry_run=args.dry_run,
            replace_existing=args.replace,
            export_sql_path=args.export_sql,
            with_events=args.with_events,
        )
    else:
        run_pipeline(
            city=args.city,
            sources=source_list,
            max_pages=args.max_pages,
            dry_run=args.dry_run,
            replace_existing=args.replace,
            export_sql_path=args.export_sql,
            with_events=args.with_events,
        )


if __name__ == "__main__":
    main()
