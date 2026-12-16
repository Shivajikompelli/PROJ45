"""Adzuna India Jobs API Handler (Layer 1 — Fetch Only).

Endpoint: https://api.adzuna.com/v1/api/jobs/in/search/{page}
Requires env vars: ADZUNA_APP_ID, ADZUNA_APP_KEY
"""

from __future__ import annotations

import json
import logging
import os
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Optional

from workers.handlers.base import BaseJobHandler, RawJobRecord

logger = logging.getLogger("hire_radar.handlers.adzuna")

ADZUNA_BASE_URL = "https://api.adzuna.com/v1/api/jobs/in/search/{page}"
DEFAULT_QUERIES = [
    "fresher software engineer",
    "graduate engineer trainee",
    "associate software engineer",
    "junior developer fresher",
    "walk in drive fresher",
    "internship",
    "software engineer",
    "data analyst fresher",
    "mechanical electrical pharma",
    "TCS Wipro Infosys Cognizant",
    "Accenture Deloitte Capgemini",
    "HCL Tech Mahindra",
]


def _format_inr_salary(sal_min: Any, sal_max: Any) -> Optional[str]:
    try:
        lo = float(sal_min) if sal_min else None
        hi = float(sal_max) if sal_max else None
    except (TypeError, ValueError):
        return None
    if not lo and not hi:
        return None
    # Adzuna IN salaries are usually annual INR
    if lo and hi and lo >= 100000:
        return f"{lo / 100000:.1f} – {hi / 100000:.1f} LPA"
    if lo and lo >= 100000:
        return f"{lo / 100000:.1f}+ LPA"
    if hi and hi >= 100000:
        return f"Up to {hi / 100000:.1f} LPA"
    return None


class AdzunaHandler(BaseJobHandler):
    name = "adzuna"
    source_tier = "AGGREGATOR_API"

    def __init__(
        self,
        app_id: Optional[str] = None,
        app_key: Optional[str] = None,
        results_per_page: int = 50,
    ) -> None:
        self.app_id = app_id or os.getenv("ADZUNA_APP_ID", "")
        self.app_key = app_key or os.getenv("ADZUNA_APP_KEY", "")
        self.results_per_page = results_per_page
        self.last_status = "OK" if (self.app_id and self.app_key) else "Auth Missing"

    def is_configured(self) -> bool:
        return bool(self.app_id and self.app_key)

    def fetch(
        self,
        city: str = "Hyderabad",
        queries: Optional[list[str]] = None,
        max_pages: int = 2,
    ) -> list[RawJobRecord]:
        if not self.is_configured():
            self.last_status = "Auth Missing"
            logger.warning("Skipping AdzunaHandler (ADZUNA_APP_ID / ADZUNA_APP_KEY not set)")
            return []

        search_queries = queries or DEFAULT_QUERIES
        records: list[RawJobRecord] = []
        seen_ids: set[str] = set()
        self.last_status = "OK"

        for q in search_queries:
            for page in range(1, max_pages + 1):
                params = urllib.parse.urlencode(
                    {
                        "app_id": self.app_id,
                        "app_key": self.app_key,
                        "what": q,
                        "where": city,
                        "results_per_page": self.results_per_page,
                        "content-type": "application/json",
                    }
                )
                url = f"{ADZUNA_BASE_URL.format(page=page)}?{params}"
                req = urllib.request.Request(
                    url,
                    headers={"User-Agent": "HireRadarBot/1.0", "Accept": "application/json"},
                )
                try:
                    with urllib.request.urlopen(req, timeout=20) as resp:
                        payload = json.loads(resp.read().decode("utf-8"))
                except urllib.error.HTTPError as exc:
                    body = exc.read().decode("utf-8", errors="replace")[:180]
                    logger.warning("Adzuna HTTP %s for query '%s' p%d: %s", exc.code, q, page, body)
                    if exc.code in (401, 403):
                        self.last_status = "Auth Missing"
                        return records
                    if exc.code == 429:
                        self.last_status = "Rate Limited"
                        return records
                    break
                except Exception as exc:
                    self.last_status = "Error"
                    logger.warning("Adzuna error for query '%s' p%d: %s", q, page, exc)
                    break

                items = payload.get("results") or []
                if not items:
                    break

                for item in items:
                    ext_id = f"adzuna-{item.get('id')}"
                    if ext_id in seen_ids:
                        continue
                    seen_ids.add(ext_id)

                    company_name = ((item.get("company") or {}).get("display_name") or "").strip()
                    title = (item.get("title") or "").strip()
                    if not company_name or not title:
                        continue

                    loc_display = ((item.get("location") or {}).get("display_name") or city).strip()
                    category_label = ((item.get("category") or {}).get("label") or "").strip()
                    created = (item.get("created") or "Live")[:10]

                    records.append(
                        RawJobRecord(
                            source=self.name,
                            source_tier="AGGREGATOR_API",
                            external_id=ext_id,
                            company_name=company_name,
                            title=title,
                            location=loc_display,
                            city=city,
                            apply_url=item.get("redirect_url") or "",
                            description=item.get("description") or "",
                            compensation=_format_inr_salary(
                                item.get("salary_min"), item.get("salary_max")
                            ),
                            posted_at=created,
                            company_industry=category_label or None,
                            lat=float(item["latitude"]) if item.get("latitude") is not None else None,
                            lng=float(item["longitude"]) if item.get("longitude") is not None else None,
                        )
                    )

        logger.info("AdzunaHandler fetched %d raw jobs for %s", len(records), city)
        return records
