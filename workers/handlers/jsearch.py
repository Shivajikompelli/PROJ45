"""JSearch (Google for Jobs via RapidAPI) Handler (Layer 1 — Fetch Only).

Endpoint: https://jsearch.p.rapidapi.com/search
Requires env var: RAPIDAPI_KEY
"""

from __future__ import annotations

import json
import logging
import os
import urllib.error
import urllib.parse
import urllib.request
from typing import Optional

from workers.handlers.base import BaseJobHandler, RawJobRecord

logger = logging.getLogger("hire_radar.handlers.jsearch")

JSEARCH_URL = "https://jsearch.p.rapidapi.com/search"
DEFAULT_QUERIES = [
    "software engineer fresher",
    "internship",
    "developer",
    "mechanical electrical pharma engineer",
]


class JSearchHandler(BaseJobHandler):
    name = "jsearch"
    source_tier = "AGGREGATOR_API"

    def __init__(self, api_key: Optional[str] = None, date_posted: str = "month") -> None:
        self.api_key = api_key or os.getenv("RAPIDAPI_KEY", "")
        self.date_posted = date_posted
        self.last_status = "OK"

    def is_configured(self) -> bool:
        return bool(self.api_key)

    def fetch(
        self,
        city: str = "Hyderabad",
        queries: Optional[list[str]] = None,
        max_pages: int = 2,
    ) -> list[RawJobRecord]:
        if not self.is_configured():
            self.last_status = "Auth Missing"
            logger.info("Skipping JSearchHandler (RAPIDAPI_KEY not set)")
            return []

        search_queries = queries or DEFAULT_QUERIES
        # Cap JSearch pages per query at 2 to protect RapidAPI monthly quota
        effective_pages = max(1, min(max_pages, 2))
        records: list[RawJobRecord] = []
        seen_ids: set[str] = set()
        self.last_status = "OK"

        for q in search_queries:
            params = urllib.parse.urlencode(
                {
                    "query": f"{q} in {city}, India",
                    "page": "1",
                    "num_pages": str(effective_pages),
                    "date_posted": self.date_posted,
                }
            )
            req = urllib.request.Request(
                f"{JSEARCH_URL}?{params}",
                headers={
                    "x-rapidapi-key": self.api_key,
                    "x-rapidapi-host": "jsearch.p.rapidapi.com",
                    "User-Agent": "HireRadarBot/1.0",
                },
            )
            try:
                with urllib.request.urlopen(req, timeout=20) as resp:
                    payload = json.loads(resp.read().decode("utf-8"))
            except urllib.error.HTTPError as exc:
                body = exc.read().decode("utf-8", errors="replace")[:180]
                logger.warning("JSearch HTTP %s for query '%s': %s", exc.code, q, body)
                if exc.code == 429:
                    self.last_status = "Rate Limited"
                    return records
                if exc.code in (401, 403):
                    self.last_status = "Auth Missing"
                    return records
                continue
            except Exception as exc:
                logger.warning("JSearch error for query '%s': %s", q, exc)
                continue

            items = payload.get("data") or []
            for item in items:
                ext_id = f"jsearch-{item.get('job_id')}"
                if ext_id in seen_ids:
                    continue
                seen_ids.add(ext_id)

                company_name = (item.get("employer_name") or "").strip()
                title = (item.get("job_title") or "").strip()
                if not company_name or not title:
                    continue

                publisher = (item.get("job_publisher") or "").strip().lower()
                if "glassdoor" in publisher:
                    source_tag = "glassdoor"
                elif "indeed" in publisher:
                    source_tag = "indeed"
                elif "naukri" in publisher:
                    source_tag = "naukri"
                elif "linkedin" in publisher:
                    source_tag = "linkedin_jsearch"
                else:
                    source_tag = self.name

                loc_parts = [
                    item.get("job_city") or city,
                    item.get("job_state") or "",
                    item.get("job_country") or "IN",
                ]
                loc_str = ", ".join(p for p in loc_parts if p)

                work_mode = "Remote" if item.get("job_is_remote") else "Onsite"
                comp = None
                if item.get("job_min_salary") and item.get("job_max_salary"):
                    curr = item.get("job_salary_currency") or "INR"
                    comp = f"{curr} {item['job_min_salary']} – {item['job_max_salary']}"

                posted = (item.get("job_posted_at_datetime_utc") or "Live")[:10]

                # Prefer direct employer portal link from apply_options when available
                apply_url = item.get("job_apply_link") or item.get("job_google_link") or ""
                apply_options = item.get("apply_options") or []
                if isinstance(apply_options, list):
                    for opt in apply_options:
                        if opt.get("is_direct") and opt.get("apply_link"):
                            apply_url = opt["apply_link"]
                            break

                records.append(
                    RawJobRecord(
                        source=source_tag,
                        source_tier="AGGREGATOR_API",
                        external_id=ext_id,
                        company_name=company_name,
                        title=title,
                        location=loc_str,
                        city=city,
                        apply_url=apply_url,
                        description=item.get("job_description") or "",
                        work_mode=work_mode,
                        compensation=comp,
                        posted_at=posted,
                        company_website=item.get("employer_website") or None,
                        company_industry=item.get("employer_company_type") or None,
                        lat=float(item["job_latitude"]) if item.get("job_latitude") is not None else None,
                        lng=float(item["job_longitude"]) if item.get("job_longitude") is not None else None,
                    )
                )

        logger.info("JSearchHandler fetched %d raw jobs (incl. Glassdoor/Indeed) for %s", len(records), city)
        return records
