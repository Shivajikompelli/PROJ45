"""Oracle Cloud HCM Direct Career-Portal Handler (Layer 1 — Fetch Only).

Queries public Oracle Recruiting Cloud HCM REST endpoints for major Hyderabad
MNCs such as Oracle India and JPMorgan Chase. No API key required.
"""

from __future__ import annotations

import json
import logging
import urllib.parse
import urllib.request
from typing import Any, Optional

from workers.handlers.base import BaseJobHandler, RawJobRecord

logger = logging.getLogger("hire_radar.handlers.oracle_hcm")

DEFAULT_ORACLE_HCM_TARGETS: list[dict[str, Any]] = [
    {
        "name": "Oracle India",
        "host": "https://eeho.fa.us2.oraclecloud.com",
        "site_number": "CX_45001",
        "sector": "IT",
        "industry": "Cloud Infrastructure & Databases",
        "hub": "HITEC City",
        "address": "Oracle Campus, Cyber Gateway, Madhapur, HITEC City, Hyderabad",
        "lat": 17.4435,
        "lng": 78.3826,
        "careers_url": "https://eeho.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_45001/jobs",
    },
    {
        "name": "JPMorgan Chase",
        "host": "https://jpmc.fa.oraclecloud.com",
        "site_number": "CX_1001",
        "sector": "IT",
        "industry": "Global Investment Banking & FinTech GCC",
        "hub": "HITEC City",
        "address": "JPMorgan Chase Towers, Knowledge City, Madhapur, Hyderabad",
        "lat": 17.4358,
        "lng": 78.3772,
        "careers_url": "https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/jobs",
    },
]


class OracleHcmHandler(BaseJobHandler):
    name = "oracle_hcm"

    def __init__(self, targets: Optional[list[dict[str, Any]]] = None) -> None:
        self.targets = targets or DEFAULT_ORACLE_HCM_TARGETS

    def fetch(
        self,
        city: str = "Hyderabad",
        queries: Optional[list[str]] = None,
        max_pages: int = 2,
    ) -> list[RawJobRecord]:
        records: list[RawJobRecord] = []
        limit = 25

        for target in self.targets:
            for page in range(max_pages):
                offset = page * limit
                finder = (
                    f"findReqs;siteNumber={target['site_number']},"
                    f"limit={limit},offset={offset},keyword={urllib.parse.quote(city)}"
                )
                url = (
                    f"{target['host']}/hcmRestApi/resources/latest/recruitingCEJobRequisitions"
                    f"?onlyData=true&expand=requisitionList.secondaryLocations&finder={finder}"
                )
                req = urllib.request.Request(
                    url,
                    headers={"User-Agent": "HireRadarBot/1.0", "Accept": "application/json"},
                )
                try:
                    with urllib.request.urlopen(req, timeout=15) as resp:
                        payload = json.loads(resp.read().decode("utf-8"))
                except Exception as exc:
                    logger.debug("OracleHCM %s failed: %s", target["name"], exc)
                    break

                items = payload.get("items") or []
                reqs = (items[0].get("requisitionList") or []) if items else []
                if not reqs:
                    break

                for job in reqs:
                    title = (job.get("Title") or "").strip()
                    primary_loc = (job.get("PrimaryLocation") or "").strip()
                    sec_locs = " ".join(
                        str(loc.get("Name") or "")
                        for loc in (job.get("secondaryLocations") or [])
                    )
                    all_locs = f"{primary_loc} {sec_locs}".lower()
                    if not title or city.lower() not in all_locs:
                        continue

                    req_id = str(job.get("Id") or title)
                    apply_url = (
                        f"{target['host']}/hcmUI/CandidateExperience/en/sites/"
                        f"{target['site_number']}/job/{req_id}"
                    )
                    records.append(
                        RawJobRecord(
                            source=self.name,
                            external_id=f"ohcm-{target['site_number']}-{req_id}",
                            company_name=target["name"],
                            title=title,
                            location=primary_loc or f"{city}, India",
                            city=city,
                            apply_url=apply_url,
                            description=f"{title} {primary_loc}",
                            work_mode="Hybrid" if job.get("WorkplaceType") == "Hybrid" else "Onsite",
                            posted_at=str(job.get("PostedDate") or "Live")[:10],
                            company_website=target["careers_url"],
                            company_industry=target["industry"],
                            company_sector_hint=target["sector"],
                            lat=target["lat"],
                            lng=target["lng"],
                            hub_hint=target["hub"],
                            address_hint=target["address"],
                        )
                    )

                if len(reqs) < limit:
                    break

        logger.info("OracleHcmHandler fetched %d raw jobs for %s", len(records), city)
        return records
