"""Stale-Job Pruning & Mark-and-Sweep Reaper for HireRadar (`workers/reaper.py`).

Implements two complementary pruning strategies:
1. Mark-and-Sweep (Tier 1 & Tier 2: `ATS_DIRECT`, `WORKDAY_PORTAL`):
   Any active job for a synced company not seen in the current `sync_run_id`
   is flipped to `is_active = FALSE` with `closed_at = NOW()`.
2. Link & TTL Reaper (Tier 3 & Tier 4: `AGGREGATOR_API`, `LINKEDIN_GUEST`):
   Any active job that:
     - returns HTTP 404 or 410, OR
     - contains "no longer accepting applications" / "position has been filled", OR
     - is past `application_deadline`, OR
     - has not been verified (`last_seen_at`) for > 21 days
   is marked `is_active = FALSE` with `closed_at = NOW()`.

The PostgreSQL trigger `trg_job_intakes_sync_company_counts` automatically
recomputes `fresher_count`, `intern_count`, and `total_open_roles` on
`public.companies` whenever `is_active` flips.
"""

from __future__ import annotations

import argparse
import sys
import urllib.error
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional

# Allow running directly as `python workers/reaper.py`
REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from workers.config import configure_logging, get_supabase_client

CLOSED_PATTERNS = (
    "no longer accepting applications",
    "position has been filled",
    "this job is no longer available",
    "job has expired",
)

TTL_DAYS = 21


@dataclass
class ReaperReport:
    mark_and_sweep_pruned: int = 0
    ttl_pruned: int = 0
    deadline_pruned: int = 0
    link_404_pruned: int = 0
    closed_banner_pruned: int = 0
    verified_links: int = 0
    uncheckable_links: int = 0
    checked_links: int = 0

    @property
    def total_pruned(self) -> int:
        return (
            self.mark_and_sweep_pruned
            + self.ttl_pruned
            + self.deadline_pruned
            + self.link_404_pruned
            + self.closed_banner_pruned
        )


def probe_job_url(url: str, timeout: float = 8.0) -> tuple[str, str]:
    """Check a job URL and return `(check_status, reason)`.

    - `'verified'`: HTTP 2xx and no closure banner detected
    - `'closed'`: HTTP 404/410 or explicit closure banner in body
    - `'uncheckable'`: HTTP 403/429/5xx, network timeout, or invalid URL
    """
    if not url or not url.startswith(("http://", "https://")):
        return "uncheckable", "skip_invalid_url"

    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml,application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            # Read first 64KB to check for closure banners without downloading huge pages
            body = resp.read(65536).decode("utf-8", errors="replace").lower()
            for pattern in CLOSED_PATTERNS:
                if pattern in body:
                    return "closed", f"closed_banner:{pattern}"
            if 200 <= resp.status < 300:
                return "verified", f"http_{resp.status}"
            return "uncheckable", f"http_{resp.status}"
    except urllib.error.HTTPError as exc:
        if exc.code in (404, 410):
            return "closed", f"http_{exc.code}"
        return "uncheckable", f"http_{exc.code}"
    except Exception as exc:
        return "uncheckable", f"network_error:{exc}"


def probe_job_url_is_closed(url: str, timeout: float = 8.0) -> tuple[bool, str]:
    """Backward-compatible wrapper returning `(is_closed, reason)`."""
    status, reason = probe_job_url(url, timeout=timeout)
    return (status == "closed"), reason


def _update_check_status(
    client: Any,
    job_ids: list[str],
    status: str,
    dry_run: bool,
) -> int:
    """Stamp `last_checked_at` and `check_status` on checked jobs (graceful pre-migration fallback)."""
    if not job_ids:
        return 0
    if dry_run or client is None:
        return len(job_ids)
    now_iso = datetime.now(timezone.utc).isoformat()
    for i in range(0, len(job_ids), 100):
        batch = job_ids[i : i + 100]
        try:
            (
                client.table("job_intakes")
                .update({"last_checked_at": now_iso, "check_status": status})
                .in_("id", batch)
                .execute()
            )
        except Exception:
            # Phase 1 columns not yet migrated — skip silently
            return 0
    return len(job_ids)


def _deactivate_job_ids(client: Any, job_ids: list[str], dry_run: bool) -> int:
    """Hide closed jobs (`is_active = False`, `closed_at = NOW()`). Never deletes rows."""
    if not job_ids:
        return 0
    if dry_run or client is None:
        return len(job_ids)
    now_iso = datetime.now(timezone.utc).isoformat()
    for i in range(0, len(job_ids), 100):
        batch = job_ids[i : i + 100]
        try:
            (
                client.table("job_intakes")
                .update(
                    {
                        "is_active": False,
                        "closed_at": now_iso,
                        "last_checked_at": now_iso,
                        "check_status": "closed",
                    }
                )
                .in_("id", batch)
                .execute()
            )
        except Exception:
            (
                client.table("job_intakes")
                .update({"is_active": False, "closed_at": now_iso})
                .in_("id", batch)
                .execute()
            )
    return len(job_ids)


def mark_and_sweep_direct_sources(
    client: Any,
    sync_run_id: str,
    synced_company_ids: list[str],
    dry_run: bool = False,
) -> int:
    """Flip active ATS_DIRECT / WORKDAY_PORTAL jobs not seen in `sync_run_id` to inactive."""
    if client is None or not synced_company_ids or not sync_run_id:
        return 0

    stale_ids: list[str] = []
    for i in range(0, len(synced_company_ids), 50):
        chunk = synced_company_ids[i : i + 50]
        res = (
            client.table("job_intakes")
            .select("id, last_seen_sync_id")
            .eq("is_active", True)
            .in_("source_tier", ["ATS_DIRECT", "WORKDAY_PORTAL"])
            .in_("company_id", chunk)
            .execute()
        )
        for row in res.data or []:
            if row.get("last_seen_sync_id") != sync_run_id:
                stale_ids.append(row["id"])

    return _deactivate_job_ids(client, stale_ids, dry_run=dry_run)


def reap_aggregator_and_guest_jobs(
    client: Any,
    ttl_days: int = TTL_DAYS,
    max_link_checks: int = 25,
    dry_run: bool = False,
) -> ReaperReport:
    """Re-check active listings (oldest `last_checked_at` first), hide closed ones, and flag uncheckable ones."""
    report = ReaperReport()
    if client is None:
        return report

    now = datetime.now(timezone.utc)
    ttl_cutoff = now - timedelta(days=ttl_days)

    try:
        res = (
            client.table("job_intakes")
            .select("id, apply_url, source_tier, last_seen_at, last_checked_at, application_deadline")
            .eq("is_active", True)
            .order("last_checked_at", desc=False, nullsfirst=True)
            .limit(500)
            .execute()
        )
    except Exception:
        res = (
            client.table("job_intakes")
            .select("id, apply_url, source_tier, last_seen_at, application_deadline")
            .eq("is_active", True)
            .in_("source_tier", ["AGGREGATOR_API", "LINKEDIN_GUEST"])
            .limit(500)
            .execute()
        )
    rows = res.data or []

    deadline_ids: list[str] = []
    ttl_ids: list[str] = []
    link_404_ids: list[str] = []
    banner_ids: list[str] = []
    verified_ids: list[str] = []
    uncheckable_ids: list[str] = []

    for row in rows:
        job_id = row["id"]

        # 1. Past application_deadline
        deadline_raw = row.get("application_deadline")
        if deadline_raw:
            try:
                dl = datetime.fromisoformat(str(deadline_raw).replace("Z", "+00:00"))
                if dl < now:
                    deadline_ids.append(job_id)
                    continue
            except ValueError:
                pass

        # 2. Unverified for > ttl_days (only for aggregator/guest tiers)
        last_seen_raw = row.get("last_seen_at")
        if last_seen_raw and row.get("source_tier") in ("AGGREGATOR_API", "LINKEDIN_GUEST"):
            try:
                ls = datetime.fromisoformat(str(last_seen_raw).replace("Z", "+00:00"))
                if ls < ttl_cutoff:
                    ttl_ids.append(job_id)
                    continue
            except ValueError:
                pass

        # 3. Live HTTP probe (bounded per run, rotating via oldest last_checked_at)
        if report.checked_links < max_link_checks and row.get("apply_url"):
            report.checked_links += 1
            status, reason = probe_job_url(str(row["apply_url"]))
            if status == "closed":
                if reason.startswith("http_"):
                    link_404_ids.append(job_id)
                else:
                    banner_ids.append(job_id)
            elif status == "verified":
                verified_ids.append(job_id)
            else:
                uncheckable_ids.append(job_id)

    report.deadline_pruned = _deactivate_job_ids(client, deadline_ids, dry_run=dry_run)
    report.ttl_pruned = _deactivate_job_ids(client, ttl_ids, dry_run=dry_run)
    report.link_404_pruned = _deactivate_job_ids(client, link_404_ids, dry_run=dry_run)
    report.closed_banner_pruned = _deactivate_job_ids(client, banner_ids, dry_run=dry_run)
    report.verified_links = _update_check_status(client, verified_ids, "verified", dry_run=dry_run)
    report.uncheckable_links = _update_check_status(client, uncheckable_ids, "uncheckable", dry_run=dry_run)
    return report


def run_reaper(
    sync_run_id: Optional[str] = None,
    synced_company_ids: Optional[list[str]] = None,
    ttl_days: int = TTL_DAYS,
    max_link_checks: int = 25,
    dry_run: bool = False,
) -> ReaperReport:
    logger = configure_logging()
    client = None if dry_run else get_supabase_client()

    if client is None:
        logger.info("Reaper running in dry-run / offline mode (no Supabase writes).")
        return ReaperReport()

    report = reap_aggregator_and_guest_jobs(
        client=client,
        ttl_days=ttl_days,
        max_link_checks=max_link_checks,
        dry_run=dry_run,
    )
    if sync_run_id:
        target_company_ids = synced_company_ids
        if target_company_ids is None:
            seen_res = (
                client.table("job_intakes")
                .select("company_id")
                .eq("last_seen_sync_id", sync_run_id)
                .in_("source_tier", ["ATS_DIRECT", "WORKDAY_PORTAL"])
                .limit(5000)
                .execute()
            )
            target_company_ids = sorted(
                {row["company_id"] for row in (seen_res.data or []) if row.get("company_id")}
            )
        if target_company_ids:
            report.mark_and_sweep_pruned = mark_and_sweep_direct_sources(
                client=client,
                sync_run_id=sync_run_id,
                synced_company_ids=target_company_ids,
                dry_run=dry_run,
            )

    logger.info(
        "Reaper complete | mark_and_sweep=%d ttl=%d deadline=%d link_404=%d banner=%d (checked_links=%d)",
        report.mark_and_sweep_pruned,
        report.ttl_pruned,
        report.deadline_pruned,
        report.link_404_pruned,
        report.closed_banner_pruned,
        report.checked_links,
    )
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description="HireRadar stale-job mark-and-sweep & link/TTL reaper.")
    parser.add_argument("--sync-run-id", type=str, default=None, help="Current sync_run_id for mark-and-sweep")
    parser.add_argument("--ttl-days", type=int, default=TTL_DAYS, help="Unverified TTL threshold in days (default: 21)")
    parser.add_argument("--max-link-checks", type=int, default=25, help="Max HTTP link probes per run")
    parser.add_argument("--dry-run", action="store_true", help="Report stale jobs without updating Supabase")
    args = parser.parse_args()
    run_reaper(
        sync_run_id=args.sync_run_id,
        ttl_days=args.ttl_days,
        max_link_checks=args.max_link_checks,
        dry_run=args.dry_run,
    )


if __name__ == "__main__":
    main()
