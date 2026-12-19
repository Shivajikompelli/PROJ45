"""Free Public Remote & Global Job Aggregators Handler (Layer 1 — Fetch Only).

Pulls live remote and global tech jobs with zero API keys from 4 public JSON APIs:
  1. Remotive  (https://remotive.com/api/remote-jobs)
  2. Jobicy    (https://jobicy.com/api/v2/remote-jobs)
  3. Himalayas (https://himalayas.app/jobs/api)
  4. Arbeitnow (https://www.arbeitnow.com/api/job-board-api)
"""

from __future__ import annotations

import json
import logging
import re
import urllib.request
from typing import Any, Optional

from workers.handlers.base import BaseJobHandler, RawJobRecord

logger = logging.getLogger("hire_radar.handlers.remote_boards")

INDIA_OR_GLOBAL_TOKENS = (
    "worldwide",
    "anywhere",
    "global",
    "remote",
    "india",
    "apac",
    "asia",
    "emea",
    "hyderabad",
    "bengaluru",
    "bangalore",
    "pune",
    "chennai",
    "mumbai",
    "delhi",
    "noida",
    "gurugram",
    "gurgaon",
)

HTML_TAG_RE = re.compile(r"<[^>]+>")


def _strip_html(text: str, limit: int = 800) -> str:
    clean = HTML_TAG_RE.sub(" ", text or "")
    clean = re.sub(r"\s+", " ", clean).strip()
    return clean[:limit]


def _get_json(url: str, timeout: float = 15.0) -> Any:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "HireRadarBot/1.0 (+https://www.hireradar.site)",
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="replace"))


def _is_india_or_worldwide(location_text: str) -> bool:
    low = (location_text or "").strip().lower()
    if not low:
        return True
    # Exclude strictly US-only / UK-only / EU-only when syncing India
    if any(
        restrict in low
        for restrict in ("usa only", "us only", "united states only", "uk only", "canada only")
    ):
        return False
    return any(tok in low for tok in INDIA_OR_GLOBAL_TOKENS)


class RemoteBoardsHandler(BaseJobHandler):
    name = "remote_boards"
    source_tier = "AGGREGATOR_API"

    def __init__(self, limit_per_board: int = 60) -> None:
        self.limit_per_board = limit_per_board
        self.last_status = "OK"

    def fetch(
        self,
        city: str = "Hyderabad",
        queries: Optional[list[str]] = None,
        max_pages: int = 2,
    ) -> list[RawJobRecord]:
        """Fetch live remote/global jobs.

        To avoid duplicating worldwide remote listings 6x across multi-city India runs,
        broad India/Worldwide remote jobs are emitted during Hyderabad or Global runs;
        other cities only emit roles explicitly mentioning that city.
        """
        self.last_status = "OK"
        include_broad_remote = city.lower() in ("hyderabad", "global", "remote", "india")
        city_low = city.lower()
        records: list[RawJobRecord] = []
        per_board_counts = {"remotive": 0, "jobicy": 0, "himalayas": 0, "arbeitnow": 0}

        # 1. Remotive (Software Dev, Data, DevOps, AI)
        try:
            data = _get_json(
                f"https://remotive.com/api/remote-jobs?limit={self.limit_per_board}"
            )
            for item in (data.get("jobs") or [])[: self.limit_per_board]:
                loc = str(item.get("candidate_required_location") or "Worldwide")
                if not include_broad_remote and city_low not in loc.lower():
                    continue
                if include_broad_remote and not _is_india_or_worldwide(loc):
                    continue
                company = (item.get("company_name") or "").strip()
                title = (item.get("title") or "").strip()
                if not company or not title:
                    continue
                tags = [str(t) for t in (item.get("tags") or [])[:6] if t]
                records.append(
                    RawJobRecord(
                        source="remotive",
                        source_tier="AGGREGATOR_API",
                        external_id=f"remotive-{item.get('id')}",
                        company_name=company,
                        title=title,
                        location=f"Remote ({loc})",
                        city=city,
                        apply_url=item.get("url") or "",
                        description=_strip_html(item.get("description") or ""),
                        work_mode="Remote",
                        compensation=(item.get("salary") or None) or None,
                        posted_at=str(item.get("publication_date") or "Live")[:10],
                        company_industry=item.get("category") or "Remote Tech",
                        company_sector_hint="IT",
                        skills_hint=tags,
                    )
                )
                per_board_counts["remotive"] += 1
        except Exception as exc:
            logger.warning("Remotive fetch failed: %s", exc)

        # 2. Jobicy (Remote Tech & Engineering)
        try:
            data = _get_json(
                f"https://jobicy.com/api/v2/remote-jobs?count={min(self.limit_per_board, 50)}"
            )
            for item in data.get("jobs") or []:
                loc = str(item.get("jobGeo") or "Anywhere")
                if not include_broad_remote and city_low not in loc.lower():
                    continue
                if include_broad_remote and not _is_india_or_worldwide(loc):
                    continue
                company = (item.get("companyName") or "").strip()
                title = (item.get("jobTitle") or "").strip()
                if not company or not title:
                    continue
                comp = None
                if item.get("annualSalaryMin") and item.get("annualSalaryMax"):
                    curr = item.get("salaryCurrency") or "USD"
                    comp = f"{curr} {item['annualSalaryMin']} – {item['annualSalaryMax']}"
                industry_list = item.get("jobIndustry") or []
                industry = industry_list[0] if isinstance(industry_list, list) and industry_list else "Remote Tech"
                records.append(
                    RawJobRecord(
                        source="jobicy",
                        source_tier="AGGREGATOR_API",
                        external_id=f"jobicy-{item.get('id')}",
                        company_name=company,
                        title=title,
                        location=f"Remote ({loc})",
                        city=city,
                        apply_url=item.get("url") or "",
                        description=_strip_html(item.get("jobExcerpt") or item.get("jobDescription") or ""),
                        work_mode="Remote",
                        compensation=comp,
                        posted_at=str(item.get("pubDate") or "Live")[:10],
                        company_industry=str(industry),
                        company_sector_hint="IT",
                    )
                )
                per_board_counts["jobicy"] += 1
        except Exception as exc:
            logger.warning("Jobicy fetch failed: %s", exc)

        # 3. Himalayas (Remote Startups with Salary Metadata)
        try:
            data = _get_json(
                f"https://himalayas.app/jobs/api?limit={min(self.limit_per_board, 50)}"
            )
            for item in data.get("jobs") or []:
                locs = item.get("locationRestrictions") or []
                loc_str = ", ".join(str(x) for x in locs) if locs else "Worldwide"
                if not include_broad_remote and city_low not in loc_str.lower():
                    continue
                if include_broad_remote and locs and not _is_india_or_worldwide(loc_str):
                    continue
                company = (item.get("companyName") or "").strip()
                title = (item.get("title") or "").strip()
                if not company or not title:
                    continue
                comp = None
                if item.get("minSalary") and item.get("maxSalary"):
                    curr = item.get("currency") or "USD"
                    comp = f"{curr} {item['minSalary']} – {item['maxSalary']}"
                ext_guid = item.get("guid") or item.get("applicationLink") or f"{company}-{title}"
                records.append(
                    RawJobRecord(
                        source="himalayas",
                        source_tier="AGGREGATOR_API",
                        external_id=f"himalayas-{abs(hash(ext_guid)) % 10**10}",
                        company_name=company,
                        title=title,
                        location=f"Remote ({loc_str})",
                        city=city,
                        apply_url=item.get("applicationLink") or item.get("guid") or "",
                        description=_strip_html(item.get("excerpt") or ""),
                        work_mode="Remote",
                        compensation=comp,
                        posted_at="Live",
                        company_industry="Remote Tech Startup",
                        company_sector_hint="IT",
                        skills_hint=[str(c) for c in (item.get("categories") or [])[:5] if c],
                    )
                )
                per_board_counts["himalayas"] += 1
        except Exception as exc:
            logger.warning("Himalayas fetch failed: %s", exc)

        # 4. Arbeitnow (Remote & Global Tech)
        try:
            data = _get_json("https://www.arbeitnow.com/api/job-board-api")
            added_arb = 0
            for item in data.get("data") or []:
                if added_arb >= self.limit_per_board:
                    break
                is_remote = bool(item.get("remote"))
                loc = str(item.get("location") or "Remote")
                if not include_broad_remote and city_low not in loc.lower():
                    continue
                if include_broad_remote and not is_remote and city_low not in loc.lower():
                    continue
                company = (item.get("company_name") or "").strip()
                title = (item.get("title") or "").strip()
                if not company or not title:
                    continue
                tags = [str(t) for t in (item.get("tags") or [])[:6] if t]
                records.append(
                    RawJobRecord(
                        source="arbeitnow",
                        source_tier="AGGREGATOR_API",
                        external_id=f"arbeitnow-{item.get('slug')}",
                        company_name=company,
                        title=title,
                        location=f"Remote ({loc})" if is_remote else loc,
                        city=city,
                        apply_url=item.get("url") or "",
                        description=_strip_html(item.get("description") or ""),
                        work_mode="Remote" if is_remote else "Hybrid",
                        posted_at="Live",
                        company_industry="Global Tech",
                        company_sector_hint="IT",
                        skills_hint=tags,
                    )
                )
                added_arb += 1
                per_board_counts["arbeitnow"] += 1
        except Exception as exc:
            logger.warning("Arbeitnow fetch failed: %s", exc)

        logger.info(
            "RemoteBoardsHandler fetched %d raw jobs for %s (breakdown=%s)",
            len(records),
            city,
            per_board_counts,
        )
        return records
