"""Amazon Jobs Direct Public JSON Handler (Layer 1 — Fetch Only).

Queries Amazon's official public search JSON endpoint:
  https://www.amazon.jobs/en/search.json?city=Hyderabad&country=IND
No API key required.
"""

from __future__ import annotations

import json
import logging
import urllib.parse
import urllib.request
from typing import Optional

from workers.handlers.base import BaseJobHandler, RawJobRecord

logger = logging.getLogger("hire_radar.handlers.amazon")

AMAZON_JOBS_URL = "https://www.amazon.jobs/en/search.json"

CITY_CAMPUS = {
    "hyderabad": {
        "hub": "Gachibowli",
        "address": "Amazon HYD13 Campus, Financial District, Nanakramguda, Hyderabad",
        "lat": 17.4162,
        "lng": 78.3404,
    },
    "bengaluru": {
        "hub": "Bengaluru ORR",
        "address": "Amazon Development Centre, World Trade Center / ORR, Bengaluru",
        "lat": 12.9292,
        "lng": 77.6845,
    },
    "pune": {
        "hub": "Pune Hinjewadi",
        "address": "Amazon Development Centre, Pune",
        "lat": 18.5890,
        "lng": 73.7360,
    },
}


class AmazonJobsHandler(BaseJobHandler):
    name = "amazon"

    def fetch(
        self,
        city: str = "Hyderabad",
        queries: Optional[list[str]] = None,
        max_pages: int = 2,
    ) -> list[RawJobRecord]:
        records: list[RawJobRecord] = []
        campus = CITY_CAMPUS.get(city.lower(), CITY_CAMPUS["hyderabad"])
        limit = 50

        for page in range(max_pages):
            params = urllib.parse.urlencode(
                {
                    "city": city,
                    "country": "IND",
                    "result_limit": limit,
                    "offset": page * limit,
                    "sort": "recent",
                }
            )
            req = urllib.request.Request(
                f"{AMAZON_JOBS_URL}?{params}",
                headers={"User-Agent": "HireRadarBot/1.0", "Accept": "application/json"},
            )
            try:
                with urllib.request.urlopen(req, timeout=15) as resp:
                    payload = json.loads(resp.read().decode("utf-8"))
            except Exception as exc:
                logger.warning("AmazonJobsHandler failed for %s p%d: %s", city, page + 1, exc)
                break

            jobs = payload.get("jobs") or []
            if not jobs:
                break

            for job in jobs:
                title = (job.get("title") or "").strip()
                if not title:
                    continue
                job_id = str(job.get("id_icims") or job.get("id") or title)
                job_path = job.get("job_path") or ""
                apply_url = (
                    f"https://www.amazon.jobs{job_path}"
                    if job_path.startswith("/")
                    else "https://www.amazon.jobs/en-in"
                )
                desc = " ".join(
                    filter(
                        None,
                        [
                            job.get("description_short"),
                            job.get("basic_qualifications"),
                            job.get("job_category"),
                        ],
                    )
                )
                records.append(
                    RawJobRecord(
                        source=self.name,
                        external_id=f"amazon-{job_id}",
                        company_name="Amazon",
                        title=title,
                        location=job.get("normalized_location") or f"{city}, India",
                        city=city,
                        apply_url=apply_url,
                        description=desc,
                        posted_at=job.get("posted_date") or "Live",
                        company_website="https://www.amazon.jobs/en-in",
                        company_industry="E-Commerce, AWS & Cloud AI",
                        company_sector_hint="IT",
                        lat=campus["lat"],
                        lng=campus["lng"],
                        hub_hint=campus["hub"],
                        address_hint=campus["address"],
                    )
                )

            if len(jobs) < limit:
                break

        logger.info("AmazonJobsHandler fetched %d raw jobs for %s", len(records), city)
        return records
