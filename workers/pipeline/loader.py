"""Application Ingestion Loader / Sink (Layer 2).

The ONLY module that writes resolved companies and jobs into Supabase or exports
an idempotent SQL file for the Supabase SQL Editor. Completely decoupled from
Layer 1 API handlers.
"""

from __future__ import annotations

import logging
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from workers.config import get_supabase_client, to_ewkt_point
from workers.pipeline.company_resolver import ResolvedCompany

logger = logging.getLogger("hire_radar.pipeline.loader")


def _esc(val: Any) -> str:
    return "'" + str(val or "").replace("'", "''") + "'"


def _sql_arr(items: list[str]) -> str:
    return "ARRAY[" + ", ".join(_esc(x) for x in items) + "]::text[]"


def load_to_supabase(companies: list[ResolvedCompany], replace_existing: bool = False) -> dict[str, int]:
    """Upsert resolved companies and jobs into Supabase."""
    client = get_supabase_client()
    if client is None:
        raise RuntimeError(
            "Supabase credentials are not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."
        )

    if replace_existing:
        logger.info("Soft-deactivating previous job_intakes (never deleting) while preserving companies...")
        now_reset = datetime.now(timezone.utc).isoformat()
        client.table("job_intakes").update(
            {"is_active": False, "closed_at": now_reset}
        ).eq("is_active", True).execute()
        client.table("companies").update(
            {"fresher_count": 0, "intern_count": 0, "total_open_roles": 0}
        ).neq("id", "__none__").execute()

    now_iso = datetime.now(timezone.utc).isoformat()
    company_rows: list[dict[str, Any]] = []
    job_rows: list[dict[str, Any]] = []

    for c in companies:
        company_rows.append(
            {
                "id": c.id,
                "name": c.name,
                "short_code": c.short_code,
                "sector": c.sector,
                "industry": c.industry,
                "city": c.city,
                "hub": c.hub,
                "address": c.address,
                "location": to_ewkt_point(c.lng, c.lat),
                "headcount_india": "Employer",
                "tier": "Global GCC" if c.sector == "IT" else "Industrial Leader",
                "hiring_momentum": "Active Hiring",
                "stability_status": "Stable",
                "ats_provider": ",".join(sorted(c.sources)),
                "fresher_count": c.fresher_count,
                "intern_count": c.intern_count,
                "total_open_roles": len(c.jobs),
                "careers_url": c.careers_url,
                "tagline": c.tagline,
            }
        )

        for j in c.jobs:
            job_rows.append(
                {
                    "id": j.id,
                    "company_id": c.id,
                    "fingerprint": j.fingerprint,
                    "intake_type": j.intake_type,
                    "title": j.title,
                    "compensation": j.compensation,
                    "batch_or_duration": j.batch_or_duration,
                    "work_mode": j.work_mode,
                    "ppo_chance": "Performance-based" if j.intake_type == "internship" else None,
                    "skills": j.skills,
                    "openings": 1,
                    "posted_ago": j.posted_ago,
                    "posted_at": j.posted_at,
                    "location_confirmed": j.location_confirmed,
                    "raw_location": j.raw_location or None,
                    "apply_url": j.apply_url,
                    "source_tier": j.source_tier,
                    "source_list": j.source_list or [j.source_tier],
                    "duplicate_hits": j.duplicate_hits,
                    "last_seen_sync_id": j.last_seen_sync_id or os.getenv("SYNC_RUN_ID") or None,
                    "last_seen_at": now_iso,
                    "application_deadline": j.application_deadline,
                    "is_active": True,
                    "closed_at": None,
                }
            )

    if company_rows:
        client.table("companies").upsert(company_rows, on_conflict="id").execute()
    if job_rows:
        # Upsert in chunks of 200; gracefully strip Phase 1 columns if SQL migration not yet applied
        phase1_cols = ("posted_at", "location_confirmed", "raw_location")
        use_phase1_cols = True
        for i in range(0, len(job_rows), 200):
            batch = job_rows[i : i + 200]
            if not use_phase1_cols:
                batch = [{k: v for k, v in r.items() if k not in phase1_cols} for r in batch]
            try:
                client.table("job_intakes").upsert(batch, on_conflict="id").execute()
            except Exception as exc:
                if use_phase1_cols and any(col in str(exc) for col in phase1_cols):
                    logger.warning("Phase 1 columns not yet migrated; retrying upsert without them.")
                    use_phase1_cols = False
                    slim = [{k: v for k, v in r.items() if k not in phase1_cols} for r in batch]
                    client.table("job_intakes").upsert(slim, on_conflict="id").execute()
                else:
                    raise

    return {"companies": len(company_rows), "jobs": len(job_rows)}


def expire_stale_jobs(hours: int = 72) -> int:
    """Mark active job_intakes unseen for more than `hours` as inactive."""
    from datetime import datetime, timedelta, timezone

    client = get_supabase_client()
    if client is None:
        return 0
    now_iso = datetime.now(timezone.utc).isoformat()
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=hours)).isoformat()
    res = (
        client.table("job_intakes")
        .update({"is_active": False, "closed_at": now_iso})
        .eq("is_active", True)
        .lt("last_seen_at", cutoff)
        .execute()
    )
    return len(res.data or [])


def export_to_sql(
    companies: list[ResolvedCompany],
    output_path: Path,
    replace_existing: bool = True,
    events: list[Any] | None = None,
) -> dict[str, int]:
    """Export resolved companies, jobs, and optional live events as an idempotent Supabase SQL file."""
    event_list = events or []
    lines = [
        "-- ============================================================================",
        "-- HireRadar — Multi-Source Live Pipeline SQL Export",
        f"-- Companies: {len(companies)} | Live Jobs: {sum(len(c.jobs) for c in companies)} | Live Events: {len(event_list)}",
        "-- ============================================================================",
        "",
        "begin;",
        "",
        "alter table public.companies",
        "  add column if not exists stability_status text not null default 'Stable',",
        "  add column if not exists ats_provider text,",
        "  add column if not exists ats_slug text,",
        "  add column if not exists fresher_count integer not null default 0,",
        "  add column if not exists intern_count integer not null default 0,",
        "  add column if not exists total_open_roles integer not null default 0,",
        "  add column if not exists website_url text not null default '',",
        "  add column if not exists country_code text not null default 'IN',",
        "  add column if not exists directory_source text not null default 'live_sync';",
        "",
        "alter table public.job_intakes",
        "  add column if not exists fingerprint text,",
        "  add column if not exists source_tier text not null default 'ATS_DIRECT',",
        "  add column if not exists source_list text[] not null default ARRAY['ATS_DIRECT']::text[],",
        "  add column if not exists duplicate_hits integer not null default 0,",
        "  add column if not exists last_seen_sync_id text,",
        "  add column if not exists application_deadline timestamptz,",
        "  add column if not exists closed_at timestamptz,",
        "  add column if not exists last_seen_at timestamptz not null default now();",
        "",
        "alter table public.tech_events",
        "  alter column company_id drop not null,",
        "  add column if not exists host_city text,",
        "  add column if not exists location geography(Point, 4326),",
        "  add column if not exists source_url text;",
        "",
    ]

    if replace_existing:
        lines.extend(
            [
                "-- Refresh live job openings while preserving permanent directory companies",
                "delete from public.job_intakes;",
                "delete from public.tech_events;",
                "update public.companies set fresher_count = 0, intern_count = 0, total_open_roles = 0;",
                "",
            ]
        )

    total_jobs = 0
    for c in companies:
        sources_str = ",".join(sorted(c.sources))
        lines.append(
            f"insert into public.companies (id, name, short_code, sector, industry, city, hub, address, location, headcount_india, tier, hiring_momentum, stability_status, ats_provider, fresher_count, intern_count, total_open_roles, careers_url, tagline) "
            f"values ({_esc(c.id)}, {_esc(c.name)}, {_esc(c.short_code)}, {_esc(c.sector)}::public.company_sector, {_esc(c.industry)}, {_esc(c.city)}, {_esc(c.hub)}, {_esc(c.address)}, st_setsrid(st_makepoint({c.lng}, {c.lat}), 4326)::geography, 'Live Verified', 'Active Employer', 'Active Hiring'::public.hiring_momentum, 'Stable', {_esc(sources_str)}, {c.fresher_count}, {c.intern_count}, {len(c.jobs)}, {_esc(c.careers_url)}, {_esc(c.tagline)}) "
            f"on conflict (id) do update set fresher_count = excluded.fresher_count, intern_count = excluded.intern_count, total_open_roles = excluded.total_open_roles, hiring_momentum = 'Active Hiring'::public.hiring_momentum, careers_url = coalesce(nullif(public.companies.careers_url, ''), excluded.careers_url), updated_at = now();"
        )

        for j in c.jobs:
            total_jobs += 1
            ppo_sql = _esc("Performance-based") if j.intake_type == "internship" else "null"
            sync_sql = _esc(j.last_seen_sync_id) if j.last_seen_sync_id else "null"
            src_list = j.source_list or [j.source_tier]
            lines.append(
                f"insert into public.job_intakes (id, company_id, fingerprint, intake_type, title, compensation, batch_or_duration, work_mode, ppo_chance, skills, openings, posted_ago, apply_url, source_tier, source_list, duplicate_hits, last_seen_sync_id, is_active, closed_at) "
                f"values ({_esc(j.id)}, {_esc(c.id)}, {_esc(j.fingerprint)}, {_esc(j.intake_type)}::public.intake_type, {_esc(j.title)}, {_esc(j.compensation)}, {_esc(j.batch_or_duration)}, {_esc(j.work_mode)}, {ppo_sql}, {_sql_arr(j.skills)}, 1, {_esc(j.posted_ago)}, {_esc(j.apply_url)}, {_esc(j.source_tier)}, {_sql_arr(src_list)}, {j.duplicate_hits}, {sync_sql}, true, null) "
                f"on conflict (id) do update set title = excluded.title, apply_url = excluded.apply_url, source_tier = excluded.source_tier, source_list = excluded.source_list, duplicate_hits = excluded.duplicate_hits, last_seen_sync_id = excluded.last_seen_sync_id, is_active = true, closed_at = null, last_seen_at = now();"
            )

    for ev in event_list:
        loc_sql = (
            f"st_setsrid(st_makepoint({ev.lng}, {ev.lat}), 4326)::geography"
            if getattr(ev, "lat", None) is not None and getattr(ev, "lng", None) is not None
            else "null"
        )
        lines.append(
            f"insert into public.tech_events (id, company_id, name, prize_pool, hiring_track, deadline, format, status, host_city, location, register_url, source_url, is_active) "
            f"values ({_esc(ev.id)}, null, {_esc(ev.name)}, {_esc(ev.prize_pool)}, {'true' if ev.hiring_track else 'false'}, {_esc(ev.deadline)}, {_esc(ev.format)}, {_esc(ev.status)}, {_esc(ev.host_city)}, {loc_sql}, {_esc(ev.register_url)}, {_esc(ev.source_url)}, true) "
            f"on conflict (id) do update set status = excluded.status, deadline = excluded.deadline;"
        )

    lines.extend(["", "commit;", ""])
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text("\n".join(lines), encoding="utf-8")
    return {"companies": len(companies), "jobs": total_jobs, "events": len(event_list)}
