"""Workday CXS Public JSON API Handler (Layer 1 — Fetch Only).

Queries Workday's public CXS job board endpoint:
  POST https://{tenant}.{wd}.myworkdayjobs.com/wday/cxs/{tenant}/{site}/jobs
No API key required.
"""

from __future__ import annotations

import json
import logging
import urllib.request
from typing import Any, Optional

from workers.handlers.base import BaseJobHandler, RawJobRecord

logger = logging.getLogger("hire_radar.handlers.workday")

DEFAULT_WORKDAY_TENANTS: list[dict[str, Any]] = [
    {
        "name": "Salesforce",
        "tenant": "salesforce",
        "wd": "wd12",
        "site": "External_Career_Site",
        "sector": "IT",
        "industry": "Enterprise CRM & Cloud AI",
        "hub": "HITEC City",
        "address": "Divyasree Orion, Raidurgam, HITEC City, Hyderabad",
        "lat": 17.4415,
        "lng": 78.3775,
        "careers_url": "https://salesforce.wd12.myworkdayjobs.com/External_Career_Site",
    },
    {
        "name": "NVIDIA",
        "tenant": "nvidia",
        "wd": "wd5",
        "site": "NVIDIAExternalCareerSite",
        "sector": "IT",
        "industry": "AI Semiconductors & GPU Systems",
        "hub": "Gachibowli",
        "address": "Gachibowli Tech Corridor, Hyderabad",
        "lat": 17.4318,
        "lng": 78.3592,
        "careers_url": "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite",
    },
    {
        "name": "Adobe",
        "tenant": "adobe",
        "wd": "wd5",
        "site": "external_experienced",
        "sector": "IT",
        "industry": "Creative & Document Cloud SaaS",
        "hub": "HITEC City",
        "address": "HITEC City, Hyderabad",
        "lat": 17.4382,
        "lng": 78.3802,
        "careers_url": "https://adobe.wd5.myworkdayjobs.com/external_experienced",
    },
    {
        "name": "S&P Global",
        "tenant": "spgi",
        "wd": "wd5",
        "site": "SPGI_Careers",
        "sector": "IT",
        "industry": "Financial Intelligence & Analytics",
        "hub": "HITEC City",
        "address": "Skyview, HITEC City, Hyderabad",
        "lat": 17.4375,
        "lng": 78.3792,
        "careers_url": "https://spgi.wd5.myworkdayjobs.com/SPGI_Careers",
    },
    {
        "name": "Broadridge",
        "tenant": "broadridge",
        "wd": "wd5",
        "site": "Careers",
        "sector": "IT",
        "industry": "FinTech & Capital Markets Infrastructure",
        "hub": "HITEC City",
        "address": "HITEC City, Hyderabad",
        "lat": 17.4442,
        "lng": 78.3865,
        "careers_url": "https://broadridge.wd5.myworkdayjobs.com/Careers",
    },
    {
        "name": "State Street",
        "tenant": "statestreet",
        "wd": "wd1",
        "site": "Global",
        "sector": "IT",
        "industry": "Institutional Financial Services & Tech",
        "hub": "HITEC City",
        "address": "Raheja Mindspace, HITEC City, Hyderabad",
        "lat": 17.4422,
        "lng": 78.3816,
        "careers_url": "https://statestreet.wd1.myworkdayjobs.com/Global",
    },
    {
        "name": "Wells Fargo",
        "tenant": "wf",
        "wd": "wd1",
        "site": "WellsFargoJobs",
        "sector": "IT",
        "industry": "Global Banking & Enterprise Engineering",
        "hub": "Gachibowli",
        "address": "Divyasree NSL Orion, Raidurgam, Hyderabad",
        "lat": 17.4378,
        "lng": 78.3742,
        "careers_url": "https://wf.wd1.myworkdayjobs.com/WellsFargoJobs",
    },
    {
        "name": "Cisco",
        "tenant": "cisco",
        "wd": "wd5",
        "site": "Cisco_Careers",
        "sector": "IT",
        "industry": "Networking, Cloud Security & AI Infrastructure",
        "hub": "Gachibowli",
        "address": "Gachibowli Tech Corridor, Hyderabad",
        "lat": 17.4342,
        "lng": 78.3680,
        "careers_url": "https://cisco.wd5.myworkdayjobs.com/Cisco_Careers",
    },
    {
        "name": "DXC Technology",
        "tenant": "dxctechnology",
        "wd": "wd1",
        "site": "DXCJobs",
        "sector": "IT",
        "industry": "Enterprise IT Services & Cloud Consulting",
        "hub": "HITEC City",
        "address": "DLF Cyber City, Gachibowli, Hyderabad",
        "lat": 17.4480,
        "lng": 78.3568,
        "careers_url": "https://dxctechnology.wd1.myworkdayjobs.com/DXCJobs",
    },
    {
        "name": "Mastercard",
        "tenant": "mastercard",
        "wd": "wd1",
        "site": "CorporateCareers",
        "sector": "IT",
        "industry": "Global Payments & FinTech Engineering",
        "hub": "Gachibowli",
        "address": "Financial District, Gachibowli, Hyderabad",
        "lat": 17.4254,
        "lng": 78.3422,
        "careers_url": "https://mastercard.wd1.myworkdayjobs.com/CorporateCareers",
    },
    {
        "name": "Citi",
        "tenant": "citi",
        "wd": "wd5",
        "site": "2",
        "sector": "IT",
        "industry": "Global Banking & Quantitative Tech",
        "hub": "HITEC City",
        "address": "HITEC City, Hyderabad",
        "lat": 17.4410,
        "lng": 78.3830,
        "careers_url": "https://citi.wd5.myworkdayjobs.com/2",
    },
]


class WorkdayHandler(BaseJobHandler):
    name = "workday"
    source_tier = "WORKDAY_PORTAL"

    def __init__(self, tenants: Optional[list[dict[str, Any]]] = None, page_size: int = 20) -> None:
        self.tenants = tenants or DEFAULT_WORKDAY_TENANTS
        self.page_size = page_size
        self.last_status = "OK"

    def fetch(
        self,
        city: str = "Hyderabad",
        queries: Optional[list[str]] = None,
        max_pages: int = 2,
    ) -> list[RawJobRecord]:
        records: list[RawJobRecord] = []
        self.last_status = "OK"

        for t in self.tenants:
            base = f"https://{t['tenant']}.{t['wd']}.myworkdayjobs.com"
            endpoint = f"{base}/wday/cxs/{t['tenant']}/{t['site']}/jobs"

            for page in range(max_pages):
                body = json.dumps(
                    {
                        "appliedFacets": {},
                        "limit": self.page_size,
                        "offset": page * self.page_size,
                        "searchText": city,
                    }
                ).encode("utf-8")

                req = urllib.request.Request(
                    endpoint,
                    data=body,
                    headers={
                        "Content-Type": "application/json",
                        "Accept": "application/json",
                        "User-Agent": "HireRadarBot/1.0",
                    },
                    method="POST",
                )
                try:
                    with urllib.request.urlopen(req, timeout=15) as resp:
                        payload = json.loads(resp.read().decode("utf-8"))
                except Exception as exc:
                    logger.debug("Workday %s failed: %s", t["name"], exc)
                    break

                postings = payload.get("jobPostings") or []
                if not postings:
                    break

                for item in postings:
                    title = (item.get("title") or "").strip()
                    loc = (item.get("locationsText") or city).strip()
                    if not title:
                        continue
                    ext_path = item.get("externalPath") or ""
                    apply_url = f"{base}/{t['site']}{ext_path}" if ext_path else t["careers_url"]
                    req_id = (item.get("bulletFields") or [ext_path])[0]
                    posted = item.get("postedOn") or "Live"

                    records.append(
                        RawJobRecord(
                            source=self.name,
                            source_tier="WORKDAY_PORTAL",
                            external_id=f"wd-{t['tenant']}-{req_id}",
                            company_name=t["name"],
                            title=title,
                            location=loc,
                            city=city,
                            apply_url=apply_url,
                            description=f"{title} {loc}",
                            posted_at=str(posted),
                            company_website=t["careers_url"],
                            company_industry=t.get("industry"),
                            company_sector_hint=t.get("sector"),
                            lat=t.get("lat"),
                            lng=t.get("lng"),
                            hub_hint=t.get("hub"),
                            address_hint=t.get("address"),
                        )
                    )

                if len(postings) < self.page_size:
                    break

        logger.info("WorkdayHandler fetched %d raw jobs for %s", len(records), city)
        return records
