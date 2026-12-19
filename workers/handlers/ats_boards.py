"""Direct ATS Boards Handler (Layer 1 — Fetch Only).

Unifies Greenhouse, Lever, Ashby, and SmartRecruiters public JSON boards
into the shared `BaseJobHandler` contract.
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Optional

from workers.config import DEFAULT_SEED_PATH
from workers.handlers.base import BaseJobHandler, RawJobRecord
from workers.ingest_ats import (
    ATS_FETCHERS,
    fetch_smartrecruiters_jobs,
    filter_jobs_by_city,
    load_companies_seed,
)

logger = logging.getLogger("hire_radar.handlers.ats")


class AtsBoardsHandler(BaseJobHandler):
    name = "ats"
    source_tier = "ATS_DIRECT"

    def __init__(self, seed_path: Path = DEFAULT_SEED_PATH) -> None:
        self.seed_path = seed_path
        self.last_status = "OK"

    def fetch(
        self,
        city: str = "Hyderabad",
        queries: Optional[list[str]] = None,
        max_pages: int = 1,
    ) -> list[RawJobRecord]:
        companies = load_companies_seed(self.seed_path)
        records: list[RawJobRecord] = []
        self.last_status = "OK"

        seen_boards: set[tuple[str, str]] = set()
        for c in companies:
            provider = (c.get("ats_provider") or "").strip().lower()
            slug = (c.get("ats_slug") or "").strip()
            if not provider or not slug:
                continue

            board_key = (provider, slug.lower())
            if board_key in seen_boards:
                continue
            seen_boards.add(board_key)

            fetcher = ATS_FETCHERS.get(provider)
            if not fetcher:
                continue

            try:
                if provider == "smartrecruiters":
                    jobs = fetch_smartrecruiters_jobs(slug, city_hint=city)
                else:
                    jobs = fetcher(slug)
                jobs = filter_jobs_by_city(jobs, city)
            except Exception as exc:
                logger.warning("ATS %s (%s/%s) failed: %s", c["name"], provider, slug, exc)
                continue

            for job in jobs:
                records.append(
                    RawJobRecord(
                        source=provider,
                        source_tier="ATS_DIRECT",
                        external_id=job.external_id,
                        company_name=c["name"],
                        title=job.title,
                        location=job.location or city,
                        city=city,
                        apply_url=job.apply_url,
                        description=job.description_text,
                        work_mode=job.work_mode,
                        posted_at="Live ATS",
                        company_website=c.get("careers_url"),
                        company_industry=c.get("industry"),
                        company_sector_hint=c.get("sector_type"),
                        lat=c.get("lat"),
                        lng=c.get("lng"),
                        hub_hint=c.get("hub"),
                        address_hint=c.get("address"),
                        skills_hint=job.skills,
                    )
                )

        logger.info("AtsBoardsHandler fetched %d raw jobs for %s", len(records), city)
        return records
