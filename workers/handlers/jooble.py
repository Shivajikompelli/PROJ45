"""Jooble REST API Handler — Tier 3 (`AGGREGATOR_API`, Fetch Only).

Endpoint: POST https://jooble.org/api/{JOOBLE_API_KEY}
Filtered for Indian fresher, graduate trainee, and internship roles.
Skips gracefully with a clear warning log if JOOBLE_API_KEY is missing.
"""

from __future__ import annotations

import json
import logging
import os
import urllib.error
import urllib.request
from typing import Optional

from workers.handlers.base import BaseJobHandler, RawJobRecord

logger = logging.getLogger("hire_radar.handlers.jooble")

JOOBLE_URL_TEMPLATE = "https://jooble.org/api/{api_key}"
DEFAULT_QUERIES = [
    "fresher software engineer",
    "graduate engineer trainee",
    "internship",
]


class JoobleHandler(BaseJobHandler):
    name = "jooble"
    source_tier = "AGGREGATOR_API"

    def __init__(self, api_key: Optional[str] = None) -> None:
        self.api_key = api_key or os.getenv("JOOBLE_API_KEY", "")
        self.last_status = "OK" if self.api_key else "Auth Missing"

    def is_configured(self) -> bool:
        return bool(self.api_key)

    def fetch(
        self,
        city: str = "Hyderabad",
        queries: Optional[list[str]] = None,
        max_pages: int = 1,
    ) -> list[RawJobRecord]:
        if not self.is_configured():
            self.last_status = "Auth Missing"
            logger.warning("Skipping JoobleHandler: JOOBLE_API_KEY is not set in .env")
            return []

        search_queries = queries or DEFAULT_QUERIES
        records: list[RawJobRecord] = []
        seen_ids: set[str] = set()
        self.last_status = "OK"

        for q in search_queries:
            for page in range(1, max_pages + 1):
                body = json.dumps(
                    {
                        "keywords": q,
                        "location": f"{city}, India",
                        "page": str(page),
                    }
                ).encode("utf-8")

                req = urllib.request.Request(
                    JOOBLE_URL_TEMPLATE.format(api_key=self.api_key),
                    data=body,
                    headers={
                        "Content-Type": "application/json",
                        "User-Agent": "HireRadarBot/1.0",
                    },
                    method="POST",
                )
                try:
                    with urllib.request.urlopen(req, timeout=18) as resp:
                        payload = json.loads(resp.read().decode("utf-8"))
                except urllib.error.HTTPError as exc:
                    if exc.code in (401, 403):
                        self.last_status = "Auth Missing"
                        logger.warning("Jooble HTTP %s (invalid/unauthorized key)", exc.code)
                        return records
                    if exc.code == 429:
                        self.last_status = "Rate Limited"
                        logger.warning("Jooble HTTP 429 rate limited")
                        return records
                    logger.warning("Jooble HTTP %s for '%s': %s", exc.code, q, exc)
                    break
                except Exception as exc:
                    self.last_status = "Error"
                    logger.warning("Jooble error for '%s': %s", q, exc)
                    break

                jobs = payload.get("jobs") or []
                if not jobs:
                    break

                for job in jobs:
                    title = (job.get("title") or "").strip()
                    company = (job.get("company") or "").strip()
                    if not title or not company:
                        continue
                    ext_id = f"jooble-{job.get('id') or f'{company}-{title}'}"
                    if ext_id in seen_ids:
                        continue
                    seen_ids.add(ext_id)

                    records.append(
                        RawJobRecord(
                            source=self.name,
                            source_tier="AGGREGATOR_API",
                            external_id=ext_id,
                            company_name=company,
                            title=title,
                            location=(job.get("location") or f"{city}, India").strip(),
                            city=city,
                            apply_url=(job.get("link") or "").strip(),
                            description=(job.get("snippet") or "").strip(),
                            compensation=(job.get("salary") or None),
                            posted_at=str(job.get("updated") or "Live")[:10],
                        )
                    )

        logger.info("JoobleHandler fetched %d raw jobs for %s", len(records), city)
        return records
