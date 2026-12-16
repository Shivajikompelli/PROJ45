"""HireRadar 4-Tier Pipeline Audit & Deduplication Diagnostic CLI (`workers/audit_pipeline.py`).

Runs a dry-run (default) or --live audit across all 4 source tiers:
  - Tier 1: ATS_DIRECT      (Greenhouse, Lever, Ashby, SmartRecruiters)
  - Tier 2: WORKDAY_PORTAL  (Workday CXS)
  - Tier 3: AGGREGATOR_API  (Adzuna India, Jooble REST)
  - Tier 4: LINKEDIN_GUEST  (LinkedIn Logged-Out Guest Search)

Prints a formatted diagnostic table:
  [Source Tier | Status | Fetched | New | Duplicates Merged | Pruned Closed]
and lists sample merged cross-source duplicates with their `source_list` and
highest-priority winning `apply_url`.
"""

from __future__ import annotations

import argparse
import sys
import uuid
from dataclasses import dataclass
from pathlib import Path

# Allow running directly via `python workers/audit_pipeline.py`
REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from workers.config import configure_logging
from workers.handlers.adzuna import AdzunaHandler
from workers.handlers.ats_boards import AtsBoardsHandler
from workers.handlers.base import RawJobRecord
from workers.handlers.jooble import JoobleHandler
from workers.handlers.linkedin_guest import LinkedInGuestHandler
from workers.handlers.workday import WorkdayHandler
from workers.pipeline.company_resolver import ResolvedJob, resolve_records
from workers.reaper import probe_job_url_is_closed, run_reaper


@dataclass
class TierAuditRow:
    tier: str
    status: str
    fetched: int
    new_unique: int
    duplicates_merged: int
    pruned_closed: int


def _combine_status(statuses: list[str]) -> str:
    if any(s == "OK" for s in statuses):
        if any(s == "Auth Missing" for s in statuses):
            return "OK (Partial Auth)"
        if any(s == "Rate Limited" for s in statuses):
            return "OK (Partial 429)"
        return "OK"
    if any(s == "Rate Limited" for s in statuses):
        return "Rate Limited"
    if any(s == "Auth Missing" for s in statuses):
        return "Auth Missing"
    return statuses[0] if statuses else "Error"


def run_audit(city: str = "Hyderabad", live: bool = False, max_pages: int = 1) -> None:
    logger = configure_logging("WARNING")
    sync_run_id = f"audit-{uuid.uuid4().hex[:10]}"

    tier_handlers = {
        "ATS_DIRECT": [AtsBoardsHandler()],
        "WORKDAY_PORTAL": [WorkdayHandler()],
        "AGGREGATOR_API": [AdzunaHandler(), JoobleHandler()],
        "LINKEDIN_GUEST": [LinkedInGuestHandler(max_retries=1, base_backoff_sec=1.0)],
    }

    tier_raw: dict[str, list[RawJobRecord]] = {}
    tier_statuses: dict[str, str] = {}
    all_raw: list[RawJobRecord] = []

    for tier_name, handlers in tier_handlers.items():
        records_for_tier: list[RawJobRecord] = []
        statuses: list[str] = []

        for handler in handlers:
            if not handler.is_configured():
                statuses.append("Auth Missing")
                continue
            try:
                recs = handler.fetch(city=city, max_pages=max_pages)
                records_for_tier.extend(recs)
                statuses.append(handler.last_status or "OK")
            except Exception as exc:
                logger.warning("Handler %s failed: %s", handler.name, exc)
                statuses.append("Error")

        tier_raw[tier_name] = records_for_tier
        tier_statuses[tier_name] = _combine_status(statuses)
        all_raw.extend(records_for_tier)

    # Run deterministic SHA-256 deduplication & priority merge across all 4 tiers
    resolved_companies = resolve_records(all_raw, sync_run_id=sync_run_id)
    all_resolved_jobs: list[tuple[str, ResolvedJob]] = [
        (company.name, job) for company in resolved_companies for job in company.jobs
    ]

    # Count per-tier New vs. Duplicates Merged
    new_by_tier: dict[str, int] = {t: 0 for t in tier_handlers}
    dups_by_tier: dict[str, int] = {t: 0 for t in tier_handlers}
    pruned_by_tier: dict[str, int] = {t: 0 for t in tier_handlers}

    # Track how many raw records from each tier merged into an existing fingerprint
    for _cname, job in all_resolved_jobs:
        if job.source_tier in new_by_tier:
            new_by_tier[job.source_tier] += 1
        # Any additional tiers in source_list represent cross-tier merges
        for extra_tier in job.source_list:
            if extra_tier != job.source_tier and extra_tier in dups_by_tier:
                dups_by_tier[extra_tier] += 1

    # Also account for within-tier duplicates (fetched - new_unique - cross_tier_merged)
    for tier_name in tier_handlers:
        fetched = len(tier_raw[tier_name])
        accounted = new_by_tier[tier_name] + dups_by_tier[tier_name]
        if fetched > accounted:
            dups_by_tier[tier_name] += fetched - accounted

    # Sample link closure probe on up to 5 aggregator/guest URLs (dry-run) or run Supabase reaper (--live)
    if live:
        synced_ids = [c.id for c in resolved_companies]
        reap = run_reaper(sync_run_id=sync_run_id, synced_company_ids=synced_ids, dry_run=False)
        pruned_by_tier["ATS_DIRECT"] = reap.mark_and_sweep_pruned
        pruned_by_tier["AGGREGATOR_API"] = reap.ttl_pruned + reap.deadline_pruned + reap.link_404_pruned
        pruned_by_tier["LINKEDIN_GUEST"] = reap.closed_banner_pruned
    else:
        for tier_name in ("AGGREGATOR_API", "LINKEDIN_GUEST"):
            sample_urls = [r.apply_url for r in tier_raw[tier_name] if r.apply_url][:3]
            for url in sample_urls:
                is_closed, _reason = probe_job_url_is_closed(url, timeout=5.0)
                if is_closed:
                    pruned_by_tier[tier_name] += 1

    # Print formatted terminal diagnostic table
    rows = [
        TierAuditRow(
            tier=t,
            status=tier_statuses[t],
            fetched=len(tier_raw[t]),
            new_unique=new_by_tier[t],
            duplicates_merged=dups_by_tier[t],
            pruned_closed=pruned_by_tier[t],
        )
        for t in ("ATS_DIRECT", "WORKDAY_PORTAL", "AGGREGATOR_API", "LINKEDIN_GUEST")
    ]

    print()
    print(f"HireRadar 4-Tier Ingestion & Deduplication Audit ({city}) | sync_id={sync_run_id} | mode={'LIVE' if live else 'DRY-RUN'}")
    print("=" * 96)
    header = f"{'Source Tier':<18} | {'Status':<18} | {'Fetched':>8} | {'New':>6} | {'Duplicates Merged':>17} | {'Pruned Closed':>13}"
    print(header)
    print("-" * 96)
    for r in rows:
        print(
            f"{r.tier:<18} | {r.status:<18} | {r.fetched:>8} | {r.new_unique:>6} | {r.duplicates_merged:>17} | {r.pruned_closed:>13}"
        )
    print("-" * 96)
    print(
        f"{'TOTAL':<18} | {'4 Tiers Audited':<18} | "
        f"{sum(r.fetched for r in rows):>8} | "
        f"{sum(r.new_unique for r in rows):>6} | "
        f"{sum(r.duplicates_merged for r in rows):>17} | "
        f"{sum(r.pruned_closed for r in rows):>13}"
    )
    print("=" * 96)
    print(f"Resolved Unique Companies: {len(resolved_companies)} | Unique Active Jobs: {len(all_resolved_jobs)}")

    # List sample merged duplicates (prioritizing cross-tier merges first, then any duplicate_hits > 0)
    merged_jobs = sorted(
        [(cname, j) for cname, j in all_resolved_jobs if j.duplicate_hits > 0 or len(j.source_list) > 1],
        key=lambda pair: (len(pair[1].source_list), pair[1].duplicate_hits),
        reverse=True,
    )

    print()
    print(f"Sample Merged Duplicates (total merged records: {len(merged_jobs)}):")
    if not merged_jobs:
        print("  (No overlapping duplicates detected across active tiers in this sample run.)")
    else:
        for cname, job in merged_jobs[:10]:
            print(
                f"  - [{cname}] {job.title[:46]:<46} | sources={job.source_list} "
                f"| hits={job.duplicate_hits} | winning_tier={job.source_tier}"
            )
            if job.apply_url:
                print(f"      apply_url: {job.apply_url[:90]}")
    print()


def main() -> None:
    parser = argparse.ArgumentParser(description="Audit all 4 HireRadar ingestion tiers and deduplication.")
    parser.add_argument("--city", type=str, default="Hyderabad", help="Target city (default: Hyderabad)")
    parser.add_argument("--live", action="store_true", help="Run live Supabase reaper checks in addition to fetch audit")
    parser.add_argument("--max-pages", type=int, default=1, help="Pages per query for audit check (default: 1)")
    args = parser.parse_args()
    run_audit(city=args.city, live=args.live, max_pages=args.max_pages)


if __name__ == "__main__":
    main()
