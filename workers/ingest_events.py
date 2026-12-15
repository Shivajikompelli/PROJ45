"""Hackathon & Campus Drive Ingestion Worker for HireRadar.

Parses public RSS/Atom and JSON feeds for hackathons and campus drives,
geocodes the host city (via curated Indian/global tech hub lookup + Nominatim
OpenStreetMap fallback), and upserts records into `public.tech_events`.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from typing import Any, Optional

from workers.config import (
    configure_logging,
    get_supabase_client,
    slugify,
    to_ewkt_point,
)

USER_AGENT = "HireRadarBot/1.0 (+https://github.com/Shivajikompelli/PROJ45)"

# Public hackathon / campus drive feeds (override via --feeds)
DEFAULT_EVENT_FEEDS: list[dict[str, str]] = [
    {
        "name": "Devpost Open Hackathons",
        "type": "json",
        "url": "https://devpost.com/api/hackathons?status[]=open&order_by=recently-added",
    },
    {
        "name": "Google News India Hackathons & Campus Drives",
        "type": "rss",
        "url": "https://news.google.com/rss/search?q=(hackathon+OR+%22campus+drive%22)+India+(Hyderabad+OR+Bengaluru+OR+Pune+OR+Chennai)&hl=en-IN&gl=IN&ceid=IN:en",
    },
]

# Fast coordinate lookup for major Indian & global tech hubs (lat, lng)
CITY_COORDINATES: dict[str, tuple[float, float]] = {
    "hyderabad": (17.4400, 78.3800),
    "hitec city": (17.4435, 78.3772),
    "gachibowli": (17.4310, 78.3428),
    "bengaluru": (12.9330, 77.6850),
    "bangalore": (12.9330, 77.6850),
    "pune": (18.5870, 73.7350),
    "hinjewadi": (18.5913, 73.7389),
    "chennai": (12.9850, 80.2450),
    "gurugram": (28.4595, 77.0266),
    "gurgaon": (28.4595, 77.0266),
    "noida": (28.5355, 77.3910),
    "new delhi": (28.6139, 77.2090),
    "delhi": (28.6139, 77.2090),
    "ncr": (28.5300, 77.1800),
    "mumbai": (19.0760, 72.8777),
    "kolkata": (22.5726, 88.3639),
    "ahmedabad": (23.0225, 72.5714),
    "kochi": (9.9312, 76.2673),
    "jaipur": (26.9124, 75.7873),
    "indore": (22.7196, 75.8577),
    "coimbatore": (11.0168, 76.9558),
    "chandigarh": (30.7333, 76.7794),
    "san francisco": (37.7749, -122.4194),
    "new york": (40.7128, -74.0060),
    "london": (51.5072, -0.1276),
    "singapore": (1.3521, 103.8198),
}

HIRING_SIGNAL_RE = re.compile(
    r"\b(hiring|ppi|ppo|campus\s+drive|placement|internship|interview|off[\s-]?campus|recruitment)\b",
    re.IGNORECASE,
)
PRIZE_RE = re.compile(r"((?:₹|INR|Rs\.?|\$)\s?[\d,]+(?:\s?(?:Lakh|Lakhs|K|M|Cr))?)", re.IGNORECASE)
HTML_TAG_RE = re.compile(r"<[^>]+>")


@dataclass
class ParsedEvent:
    id: str
    name: str
    prize_pool: str
    hiring_track: bool
    deadline: str
    format: str
    status: str
    host_city: str
    lat: Optional[float]
    lng: Optional[float]
    register_url: str
    source_url: str


def _http_get_text(url: str, timeout: float = 20.0) -> str:
    try:
        import httpx

        with httpx.Client(
            timeout=timeout,
            follow_redirects=True,
            headers={"User-Agent": USER_AGENT},
        ) as client:
            resp = client.get(url)
            resp.raise_for_status()
            return resp.text
    except ImportError:
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read().decode("utf-8", errors="replace")


def _strip_html(text: str) -> str:
    return re.sub(r"\s+", " ", HTML_TAG_RE.sub(" ", text or "")).strip()


def infer_city_from_text(text: str, explicit_location: str = "") -> str:
    candidate = (explicit_location or "").strip()
    if candidate and candidate.lower() not in ("online", "virtual", "remote", "global", "tbd"):
        return candidate

    lowered = text.lower()
    for city_key in CITY_COORDINATES:
        if re.search(rf"\b{re.escape(city_key)}\b", lowered):
            return city_key.title()

    return "Online"


class CityGeocoder:
    """Geocodes host cities via curated hub coordinates with Nominatim OSM fallback."""

    def __init__(self, enable_remote_fallback: bool = True) -> None:
        self._cache: dict[str, Optional[tuple[float, float]]] = {}
        self._enable_remote = enable_remote_fallback
        self._last_remote_ts = 0.0

    def geocode(self, city: str) -> Optional[tuple[float, float]]:
        normalized = (city or "").strip().lower()
        if not normalized or normalized in ("online", "virtual", "remote", "global"):
            return None

        if normalized in self._cache:
            return self._cache[normalized]

        # 1. Exact or substring match against curated hub dictionary
        for key, coords in CITY_COORDINATES.items():
            if key == normalized or key in normalized:
                self._cache[normalized] = coords
                return coords

        # 2. Nominatim OpenStreetMap fallback (rate-limited to 1 req/sec)
        if not self._enable_remote:
            return None

        elapsed = time.monotonic() - self._last_remote_ts
        if elapsed < 1.05:
            time.sleep(1.05 - elapsed)

        query = urllib.parse.urlencode({"q": city, "format": "json", "limit": 1})
        url = f"https://nominatim.openstreetmap.org/search?{query}"
        try:
            self._last_remote_ts = time.monotonic()
            raw = _http_get_text(url, timeout=10.0)
            payload = json.loads(raw)
            if isinstance(payload, list) and payload:
                coords = (float(payload[0]["lat"]), float(payload[0]["lon"]))
                self._cache[normalized] = coords
                return coords
        except Exception:
            pass

        self._cache[normalized] = None
        return None


def parse_json_event_feed(raw_text: str, source_url: str, geocoder: CityGeocoder) -> list[ParsedEvent]:
    payload = json.loads(raw_text)
    items = (
        payload.get("hackathons")
        or payload.get("events")
        or payload.get("items")
        or (payload if isinstance(payload, list) else [])
    )
    events: list[ParsedEvent] = []

    for item in items:
        if not isinstance(item, dict):
            continue
        name = str(item.get("title") or item.get("name") or "").strip()
        if not name:
            continue

        raw_loc = item.get("displayed_location")
        if isinstance(raw_loc, dict):
            explicit_loc = str(raw_loc.get("location") or "")
        else:
            explicit_loc = str(raw_loc or item.get("city") or item.get("location") or "")

        desc = _strip_html(str(item.get("description") or item.get("themes") or ""))
        host_city = infer_city_from_text(f"{name} {desc}", explicit_loc)
        coords = geocoder.geocode(host_city)

        prize_raw = _strip_html(str(item.get("prize_amount") or item.get("prize_pool") or ""))
        if not prize_raw:
            prize_match = PRIZE_RE.search(f"{name} {desc}")
            prize_raw = prize_match.group(1) if prize_match else "Prizes & Swag"

        deadline = str(
            item.get("submission_period_dates")
            or item.get("deadline")
            or item.get("end_date")
            or "Open Now"
        )
        register_url = str(item.get("url") or item.get("register_url") or source_url)
        is_online = host_city.lower() in ("online", "virtual", "remote")
        event_format = "Virtual" if is_online else "Online + Onsite Finale"
        hiring_track = bool(item.get("hiring_track") or HIRING_SIGNAL_RE.search(f"{name} {desc}"))

        event_hash = hashlib.sha1(f"{name}:{register_url}".encode()).hexdigest()[:10]
        events.append(
            ParsedEvent(
                id=f"ev-{slugify(name)[:36]}-{event_hash}",
                name=name,
                prize_pool=prize_raw,
                hiring_track=hiring_track,
                deadline=deadline[:64],
                format=event_format,
                status="Open",
                host_city=host_city,
                lat=coords[0] if coords else None,
                lng=coords[1] if coords else None,
                register_url=register_url,
                source_url=source_url,
            )
        )

    return events


def parse_rss_event_feed(raw_text: str, source_url: str, geocoder: CityGeocoder) -> list[ParsedEvent]:
    root = ET.fromstring(raw_text)
    items = root.findall(".//item") or root.findall(".//{http://www.w3.org/2005/Atom}entry")
    events: list[ParsedEvent] = []

    for item in items:
        title = (
            item.findtext("title")
            or item.findtext("{http://www.w3.org/2005/Atom}title")
            or ""
        ).strip()
        if not title:
            continue

        link = (item.findtext("link") or "").strip()
        if not link:
            atom_link = item.find("{http://www.w3.org/2005/Atom}link")
            if atom_link is not None:
                link = atom_link.attrib.get("href", "").strip()

        desc = _strip_html(
            item.findtext("description")
            or item.findtext("{http://www.w3.org/2005/Atom}summary")
            or ""
        )
        pub_date = (
            item.findtext("pubDate")
            or item.findtext("{http://www.w3.org/2005/Atom}updated")
            or "Upcoming"
        ).strip()

        combined = f"{title} {desc}"
        host_city = infer_city_from_text(combined)
        coords = geocoder.geocode(host_city)
        prize_match = PRIZE_RE.search(combined)
        hiring_track = bool(HIRING_SIGNAL_RE.search(combined))

        event_hash = hashlib.sha1(f"{title}:{link}".encode()).hexdigest()[:10]
        events.append(
            ParsedEvent(
                id=f"ev-{slugify(title)[:36]}-{event_hash}",
                name=title[:180],
                prize_pool=prize_match.group(1) if prize_match else "Hackathon / Campus Track",
                hiring_track=hiring_track,
                deadline=pub_date[:32],
                format="Virtual" if host_city == "Online" else "Campus / Onsite",
                status="Open",
                host_city=host_city,
                lat=coords[0] if coords else None,
                lng=coords[1] if coords else None,
                register_url=link or source_url,
                source_url=source_url,
            )
        )

    return events


def upsert_events_to_supabase(client: Any, events: list[ParsedEvent]) -> int:
    rows: list[dict[str, Any]] = []
    for ev in events:
        row: dict[str, Any] = {
            "id": ev.id,
            "company_id": None,
            "name": ev.name,
            "prize_pool": ev.prize_pool,
            "hiring_track": ev.hiring_track,
            "deadline": ev.deadline,
            "format": ev.format,
            "status": ev.status,
            "host_city": ev.host_city,
            "register_url": ev.register_url,
            "source_url": ev.source_url,
            "is_active": True,
        }
        if ev.lat is not None and ev.lng is not None:
            row["location"] = to_ewkt_point(ev.lng, ev.lat)
        rows.append(row)

    if rows:
        client.table("tech_events").upsert(rows, on_conflict="id").execute()
    return len(rows)


def run(
    feeds: Optional[list[dict[str, str]]] = None,
    dry_run: bool = False,
    limit: int = 40,
) -> list[ParsedEvent]:
    logger = configure_logging()
    feed_list = feeds or DEFAULT_EVENT_FEEDS
    geocoder = CityGeocoder(enable_remote_fallback=True)
    client = None if dry_run else get_supabase_client()

    if not dry_run and client is None:
        logger.warning("Supabase credentials not configured; running in dry-run mode.")

    collected: list[ParsedEvent] = []

    for feed in feed_list:
        url = feed["url"]
        feed_type = feed.get("type", "rss").lower()
        try:
            raw = _http_get_text(url)
            parsed = (
                parse_json_event_feed(raw, url, geocoder)
                if feed_type == "json"
                else parse_rss_event_feed(raw, url, geocoder)
            )
            logger.info("Feed '%s' yielded %d events", feed.get("name", url), len(parsed))
            collected.extend(parsed)
        except Exception as exc:
            logger.warning("Failed ingesting feed '%s': %s", feed.get("name", url), exc)

    # Deduplicate by id and cap
    deduped = list({ev.id: ev for ev in collected}.values())[:limit]

    if client is not None and deduped:
        upserted = upsert_events_to_supabase(client, deduped)
        logger.info("Upserted %d events into public.tech_events", upserted)
    else:
        logger.info("Dry-run complete: %d parsed events ready for tech_events", len(deduped))

    return deduped


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest hackathon & campus drive feeds into tech_events.")
    parser.add_argument("--dry-run", action="store_true", help="Parse and geocode without writing to Supabase")
    parser.add_argument("--limit", type=int, default=40, help="Maximum number of events to upsert")
    args = parser.parse_args()
    run(dry_run=args.dry_run, limit=args.limit)


if __name__ == "__main__":
    main()
