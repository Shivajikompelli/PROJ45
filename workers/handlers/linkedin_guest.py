"""LinkedIn Guest Job Search Handler — Tier 4 (`LINKEDIN_GUEST`, Fetch Only).

Queries the logged-out LinkedIn guest job postings endpoint:
  https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search
with exponential rate-limit backoff on HTTP 429 and closure detection.
"""

from __future__ import annotations

import html
import logging
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Optional

from workers.handlers.base import BaseJobHandler, RawJobRecord

logger = logging.getLogger("hire_radar.handlers.linkedin_guest")

LINKEDIN_GUEST_SEARCH_URL = (
    "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search"
)

DEFAULT_QUERIES = [
    "fresher software engineer",
    "graduate engineer trainee",
    "associate software engineer",
    "software engineer intern",
    "software engineer",
]

CLOSED_PHRASES = (
    "no longer accepting applications",
    "position has been filled",
    "this job is no longer available",
)

CARD_RE = re.compile(r"<li[^>]*>(.*?)</li>", re.DOTALL | re.IGNORECASE)
TITLE_RE = re.compile(r'class="base-search-card__title[^"]*"[^>]*>(.*?)</h3>', re.DOTALL | re.IGNORECASE)
COMPANY_RE = re.compile(r'class="base-search-card__subtitle[^"]*"[^>]*>(.*?)</h4>', re.DOTALL | re.IGNORECASE)
LOCATION_RE = re.compile(r'class="job-search-card__location[^"]*"[^>]*>(.*?)</span>', re.DOTALL | re.IGNORECASE)
LINK_RE = re.compile(r'class="base-card__full-link[^"]*"[^>]*href="([^"]+)"', re.DOTALL | re.IGNORECASE)
TIME_RE = re.compile(r'<time[^>]*datetime="([^"]+)"', re.DOTALL | re.IGNORECASE)
ENTITY_URN_RE = re.compile(r'data-entity-urn="urn:li:jobPosting:(\d+)"', re.IGNORECASE)
TAG_RE = re.compile(r"<[^>]+>")


def _clean_text(raw: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(TAG_RE.sub(" ", raw or ""))).strip()


def check_linkedin_job_closed(url: str, timeout: float = 10.0) -> tuple[bool, str]:
    """Check whether a LinkedIn job URL returns 404/410 or a closure banner."""
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
            "Accept-Language": "en-US,en;q=0.9",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read().decode("utf-8", errors="replace").lower()
            for phrase in CLOSED_PHRASES:
                if phrase in body:
                    return True, f"closed_banner:{phrase}"
            return False, f"http_{resp.status}"
    except urllib.error.HTTPError as exc:
        if exc.code in (404, 410):
            return True, f"http_{exc.code}"
        return False, f"http_{exc.code}"
    except Exception as exc:
        return False, f"network_error:{exc}"


class LinkedInGuestHandler(BaseJobHandler):
    name = "linkedin_guest"
    source_tier = "LINKEDIN_GUEST"

    def __init__(self, max_retries: int = 2, base_backoff_sec: float = 1.5) -> None:
        self.max_retries = max_retries
        self.base_backoff_sec = base_backoff_sec
        self.last_status = "OK"

    def _fetch_html_with_backoff(self, url: str) -> Optional[str]:
        headers = {
            "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml",
            "Accept-Language": "en-US,en;q=0.9",
        }
        for attempt in range(self.max_retries + 1):
            req = urllib.request.Request(url, headers=headers)
            try:
                with urllib.request.urlopen(req, timeout=15) as resp:
                    return resp.read().decode("utf-8", errors="replace")
            except urllib.error.HTTPError as exc:
                if exc.code == 429:
                    self.last_status = "Rate Limited"
                    if attempt < self.max_retries:
                        wait = self.base_backoff_sec * (2**attempt)
                        logger.warning("LinkedIn Guest HTTP 429 — backing off %.1fs", wait)
                        time.sleep(wait)
                        continue
                    logger.warning("LinkedIn Guest rate limited after %d retries", self.max_retries)
                    return None
                if exc.code in (401, 403):
                    self.last_status = "Rate Limited"
                    logger.warning("LinkedIn Guest blocked with HTTP %s", exc.code)
                    return None
                logger.warning("LinkedIn Guest HTTP %s", exc.code)
                return None
            except Exception as exc:
                self.last_status = "Error"
                logger.warning("LinkedIn Guest network error: %s", exc)
                return None
        return None

    def fetch(
        self,
        city: str = "Hyderabad",
        queries: Optional[list[str]] = None,
        max_pages: int = 1,
    ) -> list[RawJobRecord]:
        search_queries = queries or DEFAULT_QUERIES
        records: list[RawJobRecord] = []
        seen_ids: set[str] = set()
        self.last_status = "OK"
        any_success = False

        for q in search_queries:
            for page in range(max_pages):
                params = urllib.parse.urlencode(
                    {
                        "keywords": q,
                        "location": f"{city}, India",
                        "start": str(page * 25),
                    }
                )
                raw_html = self._fetch_html_with_backoff(f"{LINKEDIN_GUEST_SEARCH_URL}?{params}")
                if raw_html is None:
                    if self.last_status == "Rate Limited":
                        break
                    continue

                any_success = True
                cards = CARD_RE.findall(raw_html)
                if not cards:
                    break

                for card in cards:
                    card_lower = card.lower()
                    if any(phrase in card_lower for phrase in CLOSED_PHRASES):
                        continue

                    t_match = TITLE_RE.search(card)
                    c_match = COMPANY_RE.search(card)
                    if not t_match or not c_match:
                        continue

                    title = _clean_text(t_match.group(1))
                    company = _clean_text(c_match.group(1))
                    if not title or not company:
                        continue

                    l_match = LOCATION_RE.search(card)
                    loc = _clean_text(l_match.group(1)) if l_match else f"{city}, India"

                    u_match = LINK_RE.search(card)
                    raw_url = html.unescape(u_match.group(1)).split("?")[0] if u_match else ""

                    urn_match = ENTITY_URN_RE.search(card)
                    job_id = urn_match.group(1) if urn_match else f"{company}-{title}"
                    ext_id = f"li-{job_id}"
                    if ext_id in seen_ids:
                        continue
                    seen_ids.add(ext_id)

                    dt_match = TIME_RE.search(card)
                    posted = dt_match.group(1)[:10] if dt_match else "Live"

                    records.append(
                        RawJobRecord(
                            source=self.name,
                            source_tier="LINKEDIN_GUEST",
                            external_id=ext_id,
                            company_name=company,
                            title=title,
                            location=loc,
                            city=city,
                            apply_url=raw_url,
                            description=f"{title} at {company} ({loc})",
                            posted_at=posted,
                        )
                    )

            if self.last_status == "Rate Limited" and not any_success:
                break

        if any_success and records:
            self.last_status = "OK"

        logger.info("LinkedInGuestHandler fetched %d raw jobs for %s (status=%s)", len(records), city, self.last_status)
        return records
