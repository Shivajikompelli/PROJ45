"""Eightfold AI Direct Career-Portal Handler (Layer 1 — Fetch Only).

Queries public Eightfold AI job search JSON endpoints for major Hyderabad MNCs
such as Qualcomm, Micron, and PayPal. No API key required.
"""

from __future__ import annotations

import json
import logging
import urllib.parse
import urllib.request
from typing import Any, Optional

from workers.handlers.base import BaseJobHandler, RawJobRecord

logger = logging.getLogger("hire_radar.handlers.eightfold")

DEFAULT_EIGHTFOLD_TARGETS: list[dict[str, Any]] = [
    {
        "name": "Qualcomm",
        "domain": "qualcomm.com",
        "endpoint": "https://careers.qualcomm.com/api/apply/v2/jobs",
        "sector": "IT",
        "industry": "Semiconductors, 5G & Edge AI",
        "hub": "Gachibowli",
        "address": "Qualcomm Campus, Mindspace–Gachibowli, Hyderabad",
        "lat": 17.4328,
        "lng": 78.3665,
        "careers_url": "https://careers.qualcomm.com",
    },
    {
        "name": "Micron Technology",
        "domain": "micron.com",
        "endpoint": "https://careers.micron.com/api/apply/v2/jobs",
        "sector": "IT",
        "industry": "Memory & Semiconductor Engineering",
        "hub": "Gachibowli",
        "address": "Micron India Center, Financial District, Gachibowli, Hyderabad",
        "lat": 17.4220,
        "lng": 78.3385,
        "careers_url": "https://careers.micron.com",
    },
    {
        "name": "PayPal",
        "domain": "paypal.com",
        "endpoint": "https://paypal.eightfold.ai/api/apply/v2/jobs",
        "sector": "IT",
        "industry": "Digital Payments & FinTech",
        "hub": "HITEC City",
        "address": "HITEC City, Hyderabad",
        "lat": 17.4460,
        "lng": 78.3798,
        "careers_url": "https://paypal.eightfold.ai/careers",
    },
]


class EightfoldHandler(BaseJobHandler):
    name = "eightfold"

    def __init__(self, targets: Optional[list[dict[str, Any]]] = None) -> None:
        self.targets = targets or DEFAULT_EIGHTFOLD_TARGETS

    def fetch(
        self,
        city: str = "Hyderabad",
        queries: Optional[list[str]] = None,
        max_pages: int = 2,
    ) -> list[RawJobRecord]:
        records: list[RawJobRecord] = []
        page_size = 20

        for target in self.targets:
            for page in range(max_pages):
                params = urllib.parse.urlencode(
                    {
                        "domain": target["domain"],
                        "location": f"{city}, India",
                        "start": page * page_size,
                        "num": page_size,
                        "sort_by": "relevance",
                    }
                )
                req = urllib.request.Request(
                    f"{target['endpoint']}?{params}",
                    headers={"User-Agent": "HireRadarBot/1.0", "Accept": "application/json"},
                )
                try:
                    with urllib.request.urlopen(req, timeout=15) as resp:
                        payload = json.loads(resp.read().decode("utf-8"))
                except Exception as exc:
                    logger.debug("Eightfold %s failed: %s", target["name"], exc)
                    break

                positions = payload.get("positions") or []
                if not positions:
                    break

                for pos in positions:
                    title = (pos.get("name") or "").strip()
                    loc = (pos.get("location") or "").strip()
                    if not title or city.lower() not in loc.lower():
                        continue

                    pos_id = str(pos.get("id") or pos.get("ats_job_id") or title)
                    apply_url = pos.get("canonicalPositionUrl") or target["careers_url"]
                    dept = pos.get("department") or ""

                    records.append(
                        RawJobRecord(
                            source=self.name,
                            external_id=f"ef-{target['domain']}-{pos_id}",
                            company_name=target["name"],
                            title=title,
                            location=loc,
                            city=city,
                            apply_url=apply_url,
                            description=f"{title} {dept} {loc}",
                            posted_at="Live",
                            company_website=target["careers_url"],
                            company_industry=target["industry"],
                            company_sector_hint=target["sector"],
                            lat=target["lat"],
                            lng=target["lng"],
                            hub_hint=target["hub"],
                            address_hint=target["address"],
                        )
                    )

                if len(positions) < page_size:
                    break

        logger.info("EightfoldHandler fetched %d raw jobs for %s", len(records), city)
        return records
