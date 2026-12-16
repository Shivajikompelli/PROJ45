"""Multi-Source Global & Indian Tech Events Ingestion Worker (`workers/ingest_events.py`).

Pulls live hackathons, hiring challenges, and tech meetups from 5 public sources:
  1. DEVPOST     — https://devpost.com/api/hackathons?status[]=upcoming&status[]=open
  2. UNSTOP      — https://unstop.com/api/public/opportunity/search-result (hackathons & hiring-challenges)
  3. HACKEREARTH — https://www.hackerearth.com/chrome-extension/events/ (college: false)
  4. DEVFOLIO    — https://api.devfolio.co/api/search/hackathons (open hackathons)
  5. LUMA        — JSON-LD Event blocks from city pages (Hyderabad, Bengaluru, Pune, Delhi, Mumbai, SF, London)

Features:
  - Classifies `event_type`: 'Hiring Hackathon' | 'Open Hackathon' | 'Campus Drive' | 'Tech Meetup'
  - Tags `is_online`, resolves `host_city`, `country_code`, and PostGIS `location`
  - Deduplicates cross-posted events via SHA-256(`normalized_title + YYYY-MM`), merging `source_list`
  - Auto-expires events where `registration_deadline < NOW()` (`is_active = FALSE`)
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal, Optional

# Allow running directly as `python workers/ingest_events.py`
REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from workers.config import (
    configure_logging,
    get_supabase_client,
    slugify,
    to_ewkt_point,
)

USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 HireRadarBot/1.0"
)

EventType = Literal["Hiring Hackathon", "Open Hackathon", "Campus Drive", "Tech Meetup"]

DEVPOST_URL = "https://devpost.com/api/hackathons?status[]=upcoming&status[]=open"
UNSTOP_HACKATHONS_URL = (
    "https://unstop.com/api/public/opportunity/search-result?opportunity=hackathons&oppstatus=open&per_page=25"
)
UNSTOP_HIRING_URL = (
    "https://unstop.com/api/public/opportunity/search-result?opportunity=hiring-challenges&oppstatus=open&per_page=25"
)
HACKEREARTH_URL = "https://www.hackerearth.com/chrome-extension/events/"
DEVFOLIO_SEARCH_URL = "https://api.devfolio.co/api/search/hackathons"

LUMA_CITY_PAGES: list[tuple[str, str, str]] = [
    ("Hyderabad", "IN", "https://lu.ma/hyderabad"),
    ("Bengaluru", "IN", "https://lu.ma/bengaluru"),
    ("Pune", "IN", "https://lu.ma/pune"),
    ("Delhi", "IN", "https://lu.ma/delhi"),
    ("Mumbai", "IN", "https://lu.ma/mumbai"),
    ("San Francisco", "US", "https://lu.ma/sf"),
    ("London", "GB", "https://lu.ma/london"),
]

# City -> (lat, lng, country_code)
CITY_META: dict[str, tuple[float, float, str]] = {
    "hyderabad": (17.4400, 78.3800, "IN"),
    "hitec city": (17.4435, 78.3772, "IN"),
    "gachibowli": (17.4310, 78.3428, "IN"),
    "bengaluru": (12.9330, 77.6850, "IN"),
    "bangalore": (12.9330, 77.6850, "IN"),
    "pune": (18.5870, 73.7350, "IN"),
    "chennai": (12.9850, 80.2450, "IN"),
    "delhi": (28.6139, 77.2090, "IN"),
    "new delhi": (28.6139, 77.2090, "IN"),
    "gurugram": (28.4595, 77.0266, "IN"),
    "gurgaon": (28.4595, 77.0266, "IN"),
    "noida": (28.5355, 77.3910, "IN"),
    "ncr": (28.5300, 77.1800, "IN"),
    "mumbai": (19.0760, 72.8777, "IN"),
    "kolkata": (22.5726, 88.3639, "IN"),
    "ahmedabad": (23.0225, 72.5714, "IN"),
    "kochi": (9.9312, 76.2673, "IN"),
    "jaipur": (26.9124, 75.7873, "IN"),
    "indore": (22.7196, 75.8577, "IN"),
    "san francisco": (37.7749, -122.4194, "US"),
    "new york": (40.7128, -74.0060, "US"),
    "seattle": (47.6062, -122.3321, "US"),
    "austin": (30.2672, -97.7431, "US"),
    "london": (51.5072, -0.1276, "GB"),
    "singapore": (1.3521, 103.8198, "SG"),
    "dubai": (25.2048, 55.2708, "AE"),
    "berlin": (52.5200, 13.4050, "DE"),
    "toronto": (43.6532, -79.3832, "CA"),
}

HIRING_RE = re.compile(
    r"\b(hiring|ppi|ppo|placement|recruit|interview|job\s+offer|career\s+challenge|sde|software\s+engineer\s+challenge)\b",
    re.IGNORECASE,
)
CAMPUS_RE = re.compile(
    r"\b(campus\s+drive|off[\s-]?campus|college\s+drive|university\s+hiring|student\s+drive)\b",
    re.IGNORECASE,
)
MEETUP_RE = re.compile(
    r"\b(meetup|summit|conference|workshop|mixer|fireside|coffee\s+chat|networking|demo\s+day|community\s+night)\b",
    re.IGNORECASE,
)
HTML_TAG_RE = re.compile(r"<[^>]+>")
JSON_LD_RE = re.compile(
    r'<script[^>]*type=["\']application/ld\+json["\'][^>]*>(.*?)</script>',
    re.DOTALL | re.IGNORECASE,
)
MONTH_YEAR_RE = re.compile(
    r"(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+(\d{4})",
    re.IGNORECASE,
)


@dataclass
class ParsedEvent:
    id: str
    fingerprint: str
    name: str
    organization_name: str
    event_type: EventType
    prize_pool: str
    hiring_track: bool
    deadline: str
    registration_deadline: Optional[str]  # ISO-8601 timestamptz
    format: str
    status: str
    is_online: bool
    host_city: str
    country_code: str
    themes: list[str]
    lat: Optional[float]
    lng: Optional[float]
    register_url: str
    source_url: str
    source_list: list[str] = field(default_factory=list)
    is_active: bool = True


def _http_get(url: str, timeout: float = 15.0, headers: Optional[dict[str, str]] = None) -> str:
    hdrs = {"User-Agent": USER_AGENT, "Accept": "application/json,text/html,*/*"}
    if headers:
        hdrs.update(headers)
    req = urllib.request.Request(url, headers=hdrs)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="replace")


def _http_post_json(url: str, payload: dict[str, Any], timeout: float = 15.0) -> Any:
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        headers={
            "User-Agent": USER_AGENT,
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="replace"))


def _strip_html(text: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(HTML_TAG_RE.sub(" ", text or ""))).strip()


def _parse_iso_deadline(raw: Optional[str]) -> Optional[datetime]:
    if not raw:
        return None
    s = str(raw).strip()
    if not s:
        return None
    # Try ISO 8601 first
    try:
        dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        pass
    # Try Devpost date ranges like "Nov 01 - Dec 28, 2026" or "Jan 15, 2027"
    matches = list(MONTH_YEAR_RE.finditer(s))
    if matches:
        last = matches[-1].group(0).replace(",", "")
        for fmt in ("%b %d %Y", "%B %d %Y"):
            try:
                return datetime.strptime(last, fmt).replace(tzinfo=timezone.utc)
            except ValueError:
                continue
    return None


def classify_event_type(title: str, desc: str = "", source_hint: str = "") -> tuple[EventType, bool]:
    blob = f"{title} {desc} {source_hint}"
    if CAMPUS_RE.search(blob):
        return "Campus Drive", True
    if HIRING_RE.search(blob) or source_hint == "hiring":
        return "Hiring Hackathon", True
    if source_hint == "meetup" or (MEETUP_RE.search(blob) and "hackathon" not in blob.lower()):
        return "Tech Meetup", False
    return "Open Hackathon", False


def compute_event_fingerprint(title: str, deadline_dt: Optional[datetime]) -> str:
    norm_title = re.sub(r"[^a-z0-9]+", " ", (title or "").lower()).strip()
    ym = deadline_dt.strftime("%Y-%m") if deadline_dt else datetime.now(timezone.utc).strftime("%Y-%m")
    return hashlib.sha256(f"{norm_title}|{ym}".encode("utf-8")).hexdigest()


class CityGeocoder:
    """Geocodes host cities via curated hub metadata with optional Nominatim OSM fallback."""

    def __init__(self, enable_remote_fallback: bool = False) -> None:
        self._cache: dict[str, Optional[tuple[float, float, str]]] = {}
        self._enable_remote = enable_remote_fallback
        self._last_remote_ts = 0.0

    def resolve(self, city_text: str, default_country: str = "IN") -> tuple[str, str, Optional[float], Optional[float]]:
        raw = (city_text or "").strip()
        lowered = raw.lower()
        if not lowered or lowered in ("online", "virtual", "remote", "global", "anywhere", "worldwide"):
            # Use Hyderabad/India HQ fallback for India-scoped online events, or Global HQ
            if default_country == "IN":
                return "Global Online", "IN", 17.4400, 78.3800
            return "Global Online", "GLOBAL", 37.7749, -122.4194

        if lowered in self._cache:
            cached = self._cache[lowered]
            if cached:
                return raw.title(), cached[2], cached[0], cached[1]
            return raw.title(), default_country, None, None

        for key, (lat, lng, cc) in CITY_META.items():
            if key == lowered or re.search(rf"\b{re.escape(key)}\b", lowered):
                self._cache[lowered] = (lat, lng, cc)
                return key.title(), cc, lat, lng

        if self._enable_remote:
            elapsed = time.monotonic() - self._last_remote_ts
            if elapsed < 1.05:
                time.sleep(1.05 - elapsed)
            try:
                self._last_remote_ts = time.monotonic()
                q = urllib.parse.urlencode({"q": raw, "format": "json", "limit": 1})
                payload = json.loads(_http_get(f"https://nominatim.openstreetmap.org/search?{q}", timeout=8.0))
                if isinstance(payload, list) and payload:
                    lat, lng = float(payload[0]["lat"]), float(payload[0]["lon"])
                    self._cache[lowered] = (lat, lng, default_country)
                    return raw.title(), default_country, lat, lng
            except Exception:
                pass

        self._cache[lowered] = None
        return raw.title(), default_country, None, None


def _build_event(
    *,
    source: str,
    name: str,
    organization_name: str,
    prize_pool: str,
    deadline_str: str,
    deadline_dt: Optional[datetime],
    location_text: str,
    is_online: bool,
    themes: list[str],
    register_url: str,
    source_url: str,
    geocoder: CityGeocoder,
    source_hint: str = "",
    default_country: str = "GLOBAL",
) -> ParsedEvent:
    event_type, hiring_track = classify_event_type(name, f"{organization_name} {' '.join(themes)}", source_hint)
    host_city, country_code, lat, lng = geocoder.resolve(
        "Online" if is_online else location_text, default_country=default_country
    )
    if not is_online and host_city == "Global Online":
        is_online = True

    fp = compute_event_fingerprint(name, deadline_dt)
    now = datetime.now(timezone.utc)
    is_active = True
    status = "Open"
    if deadline_dt is not None:
        if deadline_dt < now:
            is_active = False
            status = "Closed"
        elif (deadline_dt - now).days <= 5:
            status = "Closing Soon"

    return ParsedEvent(
        id=f"ev-{fp[:16]}",
        fingerprint=fp,
        name=name[:180],
        organization_name=organization_name[:120] or source.title(),
        event_type=event_type,
        prize_pool=prize_pool or ("Direct Hiring Track" if hiring_track else "Prizes & Swag"),
        hiring_track=hiring_track,
        deadline=deadline_str[:64] or (deadline_dt.strftime("%d %b %Y") if deadline_dt else "Open Now"),
        registration_deadline=deadline_dt.isoformat() if deadline_dt else None,
        format="Virtual" if is_online else "Campus / Onsite",
        status=status,
        is_online=is_online,
        host_city=host_city,
        country_code=country_code,
        themes=themes[:6],
        lat=lat,
        lng=lng,
        register_url=register_url or source_url,
        source_url=source_url,
        source_list=[source],
        is_active=is_active,
    )


# ---------------------------------------------------------------------------
# 1. Devpost Global
# ---------------------------------------------------------------------------
def fetch_devpost_events(geocoder: CityGeocoder) -> list[ParsedEvent]:
    payload = json.loads(_http_get(DEVPOST_URL))
    items = payload.get("hackathons") or []
    events: list[ParsedEvent] = []

    for item in items:
        title = _strip_html(str(item.get("title") or ""))
        if not title:
            continue
        org = _strip_html(str(item.get("organization_name") or "Devpost"))
        dates = _strip_html(str(item.get("submission_period_dates") or ""))
        deadline_dt = _parse_iso_deadline(dates)
        prize = _strip_html(str(item.get("prize_amount") or ""))
        raw_loc = item.get("displayed_location")
        loc_str = _strip_html(str(raw_loc.get("location") if isinstance(raw_loc, dict) else raw_loc or "Online"))
        is_online = "online" in loc_str.lower() or not loc_str
        themes = [
            _strip_html(str(t.get("name") if isinstance(t, dict) else t))
            for t in (item.get("themes") or [])
            if t
        ]
        url = str(item.get("url") or DEVPOST_URL)

        events.append(
            _build_event(
                source="DEVPOST",
                name=title,
                organization_name=org,
                prize_pool=prize,
                deadline_str=dates,
                deadline_dt=deadline_dt,
                location_text=loc_str,
                is_online=is_online,
                themes=themes,
                register_url=url,
                source_url=DEVPOST_URL,
                geocoder=geocoder,
                default_country="GLOBAL",
            )
        )
    return events


# ---------------------------------------------------------------------------
# 2. Unstop India (Hackathons & Hiring Challenges)
# ---------------------------------------------------------------------------
def fetch_unstop_events(geocoder: CityGeocoder) -> list[ParsedEvent]:
    events: list[ParsedEvent] = []
    endpoints = [
        (UNSTOP_HACKATHONS_URL, "hackathon"),
        (UNSTOP_HIRING_URL, "hiring"),
    ]
    for url, hint in endpoints:
        try:
            payload = json.loads(_http_get(url))
        except Exception:
            continue

        data_node = payload.get("data") or {}
        items = data_node.get("data") if isinstance(data_node, dict) else []
        if not isinstance(items, list):
            continue

        for item in items:
            title = _strip_html(str(item.get("title") or ""))
            if not title:
                continue
            org = _strip_html(str(((item.get("organisation") or {}).get("name")) or "Unstop"))
            reg = item.get("regnRequirements") or {}
            deadline_raw = reg.get("end_regn_dt") or item.get("end_date")
            deadline_dt = _parse_iso_deadline(deadline_raw)
            region = str(item.get("region") or "online").lower()
            is_online = region == "online"

            # Extract city from jobDetail or filters if offline
            loc_str = "Online" if is_online else "India"
            job_detail = item.get("jobDetail") or {}
            if isinstance(job_detail, dict) and job_detail.get("locations"):
                locs = job_detail.get("locations")
                if isinstance(locs, list) and locs:
                    loc_str = str(locs[0])

            prizes = item.get("prizes") or []
            prize_str = ""
            if isinstance(prizes, list) and prizes:
                cash = sum(float(p.get("cash") or 0) for p in prizes if isinstance(p, dict))
                if cash > 0:
                    prize_str = f"₹{int(cash):,}"
            if not prize_str:
                prize_str = "Hiring Challenge + PPI" if hint == "hiring" else "Prizes & Certificates"

            pub_url = str(item.get("public_url") or "")
            full_url = f"https://unstop.com/{pub_url.lstrip('/')}" if pub_url else "https://unstop.com"
            themes = [
                str(f.get("name"))
                for f in (item.get("filters") or [])
                if isinstance(f, dict) and f.get("name")
            ]

            events.append(
                _build_event(
                    source="UNSTOP",
                    name=title,
                    organization_name=org,
                    prize_pool=prize_str,
                    deadline_str=deadline_dt.strftime("%d %b %Y") if deadline_dt else "Open Now",
                    deadline_dt=deadline_dt,
                    location_text=loc_str,
                    is_online=is_online,
                    themes=themes,
                    register_url=full_url,
                    source_url=url,
                    geocoder=geocoder,
                    source_hint=hint,
                    default_country="IN",
                )
            )
    return events


# ---------------------------------------------------------------------------
# 3. HackerEarth Hiring Challenges & Hackathons
# ---------------------------------------------------------------------------
def fetch_hackerearth_events(geocoder: CityGeocoder) -> list[ParsedEvent]:
    payload = json.loads(_http_get(HACKEREARTH_URL))
    items = payload.get("response") or []
    events: list[ParsedEvent] = []

    for item in items:
        if not isinstance(item, dict):
            continue
        if item.get("college") is True:
            continue
        status_raw = str(item.get("status") or "").upper()
        if status_raw not in ("ONGOING", "UPCOMING", ""):
            continue

        title = _strip_html(str(item.get("title") or ""))
        if not title:
            continue
        ctype = str(item.get("challenge_type") or "").lower()
        hint = "hiring" if "hiring" in ctype or "hiring" in title.lower() else "hackathon"
        deadline_dt = _parse_iso_deadline(item.get("end_utc_tz") or item.get("end_timestamp"))
        url = str(item.get("url") or "https://www.hackerearth.com/challenges/")

        events.append(
            _build_event(
                source="HACKEREARTH",
                name=title,
                organization_name="HackerEarth",
                prize_pool="Hiring Track / Prizes" if hint == "hiring" else "Cash Prizes & Swag",
                deadline_str=deadline_dt.strftime("%d %b %Y") if deadline_dt else "Live",
                deadline_dt=deadline_dt,
                location_text="Online",
                is_online=True,
                themes=[ctype.title()] if ctype else ["Coding"],
                register_url=url,
                source_url=HACKEREARTH_URL,
                geocoder=geocoder,
                source_hint=hint,
                default_country="IN",
            )
        )
    return events


# ---------------------------------------------------------------------------
# 4. Devfolio Active Hackathons
# ---------------------------------------------------------------------------
def fetch_devfolio_events(geocoder: CityGeocoder) -> list[ParsedEvent]:
    events: list[ParsedEvent] = []
    try:
        payload = _http_post_json(
            DEVFOLIO_SEARCH_URL,
            {"type": "application_open", "from": 0, "size": 20},
        )
        hits = ((payload.get("hits") or {}).get("hits")) or []
        for hit in hits:
            src = hit.get("_source") or {}
            title = _strip_html(str(src.get("name") or ""))
            if not title:
                continue
            slug = str(src.get("slug") or "")
            url = f"https://{slug}.devfolio.co" if slug else "https://devfolio.co/hackathons"
            is_online = bool(src.get("is_online", True))
            loc = str(src.get("city") or src.get("location") or ("Online" if is_online else "India"))
            deadline_dt = _parse_iso_deadline(src.get("ends_at") or src.get("apply_ends_at"))
            themes = [str(t.get("name")) for t in (src.get("themes") or []) if isinstance(t, dict) and t.get("name")]

            events.append(
                _build_event(
                    source="DEVFOLIO",
                    name=title,
                    organization_name=str(src.get("tagline") or "Devfolio")[:80],
                    prize_pool="Devfolio Hackathon Prizes",
                    deadline_str=deadline_dt.strftime("%d %b %Y") if deadline_dt else "Open Now",
                    deadline_dt=deadline_dt,
                    location_text=loc,
                    is_online=is_online,
                    themes=themes,
                    register_url=url,
                    source_url=DEVFOLIO_SEARCH_URL,
                    geocoder=geocoder,
                    default_country="IN",
                )
            )
    except Exception:
        pass
    return events


# ---------------------------------------------------------------------------
# 5. Luma City Events (JSON-LD Event parser across 7 global & Indian cities)
# ---------------------------------------------------------------------------
def _extract_jsonld_events(raw_html: str) -> list[dict[str, Any]]:
    found: list[dict[str, Any]] = []
    for block in JSON_LD_RE.findall(raw_html):
        try:
            parsed = json.loads(block.strip())
        except Exception:
            continue
        nodes = parsed if isinstance(parsed, list) else [parsed]
        for node in nodes:
            if not isinstance(node, dict):
                continue
            ntype = node.get("@type")
            if ntype == "Event":
                found.append(node)
            elif ntype == "ItemList" and isinstance(node.get("itemListElement"), list):
                for el in node["itemListElement"]:
                    item = el.get("item") if isinstance(el, dict) else None
                    if isinstance(item, dict) and item.get("@type") == "Event":
                        found.append(item)
            elif isinstance(node.get("@graph"), list):
                for g in node["@graph"]:
                    if isinstance(g, dict) and g.get("@type") == "Event":
                        found.append(g)
    return found


def fetch_luma_city_events(geocoder: CityGeocoder) -> list[ParsedEvent]:
    events: list[ParsedEvent] = []
    for city_name, country_code, page_url in LUMA_CITY_PAGES:
        try:
            raw_html = _http_get(page_url, timeout=12.0)
        except Exception:
            continue

        ld_events = _extract_jsonld_events(raw_html)
        for ev in ld_events[:10]:
            title = _strip_html(str(ev.get("name") or ""))
            if not title:
                continue
            org_node = ev.get("organizer")
            if isinstance(org_node, list) and org_node:
                org_node = org_node[0]
            org = _strip_html(str(org_node.get("name") if isinstance(org_node, dict) else org_node or "Luma"))
            start_dt = _parse_iso_deadline(ev.get("endDate") or ev.get("startDate"))
            att_mode = str(ev.get("eventAttendanceMode") or "").lower()
            is_online = "online" in att_mode
            url = str(ev.get("url") or page_url)

            events.append(
                _build_event(
                    source="LUMA",
                    name=title,
                    organization_name=org,
                    prize_pool="Community Meetup / Networking",
                    deadline_str=start_dt.strftime("%d %b %Y") if start_dt else "Upcoming",
                    deadline_dt=start_dt,
                    location_text=city_name,
                    is_online=is_online,
                    themes=["Tech Meetup", city_name],
                    register_url=url,
                    source_url=page_url,
                    geocoder=geocoder,
                    source_hint="meetup",
                    default_country=country_code,
                )
            )
    return events


# ---------------------------------------------------------------------------
# Deduplication, Auto-Expiry & Persistence
# ---------------------------------------------------------------------------
def deduplicate_events(events: list[ParsedEvent]) -> tuple[list[ParsedEvent], int]:
    by_fp: dict[str, ParsedEvent] = {}
    merged_count = 0

    for ev in events:
        existing = by_fp.get(ev.fingerprint)
        if existing is not None:
            merged_count += 1
            for src in ev.source_list:
                if src not in existing.source_list:
                    existing.source_list.append(src)
            if not existing.prize_pool and ev.prize_pool:
                existing.prize_pool = ev.prize_pool
            if ev.hiring_track:
                existing.hiring_track = True
                if existing.event_type == "Open Hackathon":
                    existing.event_type = "Hiring Hackathon"
            existing.themes = list(dict.fromkeys([*existing.themes, *ev.themes]))[:6]
            continue
        by_fp[ev.fingerprint] = ev

    return list(by_fp.values()), merged_count


def expire_past_events_in_supabase(client: Any) -> int:
    if client is None:
        return 0
    now_iso = datetime.now(timezone.utc).isoformat()
    res = (
        client.table("tech_events")
        .update({"is_active": False, "status": "Closed"})
        .eq("is_active", True)
        .lt("registration_deadline", now_iso)
        .execute()
    )
    return len(res.data or [])


def upsert_events_to_supabase(client: Any, events: list[ParsedEvent]) -> int:
    rows: list[dict[str, Any]] = []
    for ev in events:
        row: dict[str, Any] = {
            "id": ev.id,
            "company_id": None,
            "name": ev.name,
            "organization_name": ev.organization_name,
            "event_type": ev.event_type,
            "prize_pool": ev.prize_pool,
            "hiring_track": ev.hiring_track,
            "deadline": ev.deadline,
            "registration_deadline": ev.registration_deadline,
            "format": ev.format,
            "status": ev.status,
            "is_online": ev.is_online,
            "host_city": ev.host_city,
            "country_code": ev.country_code,
            "themes": ev.themes,
            "fingerprint": ev.fingerprint,
            "source_list": ev.source_list,
            "register_url": ev.register_url,
            "source_url": ev.source_url,
            "is_active": ev.is_active,
        }
        if ev.lat is not None and ev.lng is not None:
            row["location"] = to_ewkt_point(ev.lng, ev.lat)
        rows.append(row)

    if rows:
        for i in range(0, len(rows), 100):
            client.table("tech_events").upsert(rows[i : i + 100], on_conflict="id").execute()
    return len(rows)


def export_events_sql(events: list[ParsedEvent], output_path: Path) -> int:
    esc = lambda v: "'" + str(v or "").replace("'", "''") + "'"
    arr = lambda xs: "ARRAY[" + ", ".join(esc(x) for x in xs) + "]::text[]"
    lines = [
        "-- ============================================================================",
        f"-- HireRadar — Live Multi-Source Tech Events Sync ({len(events)} events)",
        "-- ============================================================================",
        "begin;",
        "update public.tech_events set is_active = false, status = 'Closed' where is_active = true and registration_deadline is not null and registration_deadline < now();",
        "",
    ]
    for ev in events:
        loc_sql = (
            f"st_setsrid(st_makepoint({ev.lng}, {ev.lat}), 4326)::geography"
            if ev.lat is not None and ev.lng is not None
            else "null"
        )
        dl_sql = f"{esc(ev.registration_deadline)}::timestamptz" if ev.registration_deadline else "null"
        lines.append(
            f"insert into public.tech_events (id, company_id, name, organization_name, event_type, prize_pool, hiring_track, deadline, registration_deadline, format, status, is_online, host_city, country_code, themes, fingerprint, source_list, location, register_url, source_url, is_active) "
            f"values ({esc(ev.id)}, null, {esc(ev.name)}, {esc(ev.organization_name)}, {esc(ev.event_type)}, {esc(ev.prize_pool)}, {'true' if ev.hiring_track else 'false'}, {esc(ev.deadline)}, {dl_sql}, {esc(ev.format)}, {esc(ev.status)}, {'true' if ev.is_online else 'false'}, {esc(ev.host_city)}, {esc(ev.country_code)}, {arr(ev.themes)}, {esc(ev.fingerprint)}, {arr(ev.source_list)}, {loc_sql}, {esc(ev.register_url)}, {esc(ev.source_url)}, {'true' if ev.is_active else 'false'}) "
            f"on conflict (id) do update set status = excluded.status, is_active = excluded.is_active, source_list = excluded.source_list, prize_pool = excluded.prize_pool;"
        )
    lines.extend(["", "commit;", ""])
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text("\n".join(lines), encoding="utf-8")
    return len(events)


def run(
    dry_run: bool = False,
    limit: int = 120,
    export_sql: Optional[Path] = None,
) -> list[ParsedEvent]:
    logger = configure_logging("WARNING")
    geocoder = CityGeocoder(enable_remote_fallback=False)

    fetchers = [
        ("DEVPOST", fetch_devpost_events),
        ("UNSTOP", fetch_unstop_events),
        ("HACKEREARTH", fetch_hackerearth_events),
        ("DEVFOLIO", fetch_devfolio_events),
        ("LUMA", fetch_luma_city_events),
    ]

    raw_events: list[ParsedEvent] = []
    counts_by_source: dict[str, tuple[str, int]] = {}

    for src_name, fn in fetchers:
        try:
            evs = fn(geocoder)
            counts_by_source[src_name] = ("OK" if evs else "Empty/Blocked", len(evs))
            raw_events.extend(evs)
        except Exception as exc:
            logger.warning("Event fetcher %s failed: %s", src_name, exc)
            counts_by_source[src_name] = (f"Error ({type(exc).__name__})", 0)

    deduped, merged_dups = deduplicate_events(raw_events)
    active_events = [e for e in deduped if e.is_active][:limit]
    expired_local = sum(1 for e in deduped if not e.is_active)

    client = None if dry_run else get_supabase_client()
    db_upserted = 0
    db_expired = 0
    mode_label = "DRY-RUN"

    if client is not None and not dry_run:
        try:
            db_expired = expire_past_events_in_supabase(client)
            db_upserted = upsert_events_to_supabase(client, active_events)
            mode_label = "SUPABASE LIVE"
        except Exception as exc:
            logger.warning("Supabase upsert skipped (%s); falling back to dry-run summary.", exc)
            mode_label = "DRY-RUN (Supabase write unavailable)"

    if export_sql is not None:
        export_events_sql(active_events, export_sql)

    print()
    print(f"HireRadar Multi-Source Tech Events Ingestion | mode={mode_label}")
    print("=" * 78)
    print(f"{'Source':<15} | {'Status':<20} | {'Fetched':>8} | {'Active Ready':>12}")
    print("-" * 78)
    for src_name, _ in fetchers:
        st, fetched = counts_by_source[src_name]
        active_for_src = sum(1 for e in active_events if src_name in e.source_list)
        print(f"{src_name:<15} | {st:<20} | {fetched:>8} | {active_for_src:>12}")
    print("-" * 78)
    print(
        f"Total Raw: {len(raw_events)} | Unique Active: {len(active_events)} "
        f"| Duplicates Merged: {merged_dups} | Auto-Expired: {expired_local + db_expired}"
    )
    if db_upserted:
        print(f"Supabase Upserted: {db_upserted} rows into public.tech_events")
    if export_sql:
        print(f"Exported SQL: {export_sql} ({len(active_events)} events)")
    print("=" * 78)

    # Breakdown by event_type & online/in-person
    online_cnt = sum(1 for e in active_events if e.is_online)
    inperson_cnt = len(active_events) - online_cnt
    by_type: dict[str, int] = {}
    for e in active_events:
        by_type[e.event_type] = by_type.get(e.event_type, 0) + 1
    print(f"Online: {online_cnt} | In-Person: {inperson_cnt} | By Type: {by_type}")
    print()

    return active_events


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest global & Indian hackathons, hiring challenges, and meetups.")
    parser.add_argument("--dry-run", action="store_true", help="Fetch, classify, and deduplicate without writing to Supabase")
    parser.add_argument("--limit", type=int, default=120, help="Maximum active events to keep (default: 120)")
    parser.add_argument("--export-sql", type=Path, default=None, help="Optional path to write SQL sync file")
    args = parser.parse_args()
    run(dry_run=args.dry_run, limit=args.limit, export_sql=args.export_sql)


if __name__ == "__main__":
    main()
