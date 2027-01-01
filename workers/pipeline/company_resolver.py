"""Company Resolver, Hub Geocoder, and Cross-Aggregator Deduplicator (Layer 2).

Takes `RawJobRecord[]` emitted by any combination of Layer 1 API handlers,
canonicalizes company names, assigns accurate Hyderabad / Indian hub coordinates,
deduplicates jobs across sources, and outputs clean `ResolvedCompany` bundles
ready for the application loader.
"""

from __future__ import annotations

import hashlib
import math
import re
from dataclasses import dataclass, field
from typing import Optional

from workers.config import make_short_code, slugify
from workers.handlers.base import RawJobRecord
from workers.pipeline.classifier import (
    SectorType,
    classify_job,
    classify_sector,
    extract_skills,
    infer_work_mode,
)

# Hyderabad tech & industrial corridor anchor centers (lat, lng)
HYDERABAD_HUBS: dict[str, tuple[float, float]] = {
    "HITEC City": (17.4435, 78.3772),
    "Gachibowli": (17.4310, 78.3480),
    "Financial District": (17.4185, 78.3420),
    "Madhapur": (17.4485, 78.3915),
    "Kondapur": (17.4622, 78.3568),
    "Balanagar IDA": (17.4685, 78.4450),
    "Begumpet": (17.4447, 78.4664),
    "Banjara Hills": (17.4156, 78.4347),
    "Uppal": (17.4018, 78.5602),
    "Genome Valley": (17.6380, 78.5720),
}

CITY_DEFAULT_CENTERS: dict[str, tuple[float, float]] = {
    "hyderabad": (17.4400, 78.3800),
    "bengaluru": (12.9330, 77.6850),
    "mumbai": (19.0760, 72.8777),
    "pune": (18.5870, 73.7350),
    "chennai": (12.9850, 80.2450),
    "ncr": (28.5300, 77.1800),
    "kolkata": (22.5726, 88.3639),
    "ahmedabad": (23.0225, 72.5714),
    "kochi": (9.9312, 76.2673),
    "jaipur": (26.9124, 75.7873),
    "chandigarh": (30.7333, 76.7794),
    "indore": (22.7196, 75.8577),
    "coimbatore": (11.0168, 76.9558),
    "thiruvananthapuram": (8.5241, 76.9366),
    "location unconfirmed": (20.5937, 78.9629),
}

# Strict city matching: a job is placed in a city ONLY if its own location string
# explicitly names that city or one of its known hubs/suburbs.
CITY_LOCATION_KEYWORDS: list[tuple[str, tuple[str, ...]]] = [
    ("Hyderabad", (
        "hyderabad", "secunderabad", "hitec city", "hi-tech city", "gachibowli",
        "madhapur", "kondapur", "nanakramguda", "financial district", "begumpet",
        "banjara hills", "jubilee hills", "uppal", "balanagar", "genome valley",
        "shamshabad", "pocharam", "raidurg", "kukatpally", "telangana",
    )),
    ("Bengaluru", (
        "bengaluru", "bangalore", "whitefield", "electronic city", "koramangala",
        "indiranagar", "bellandur", "marathahalli", "manyata", "hebbal",
        "hsr layout", "sarjapur", "outer ring road", "karnataka",
    )),
    ("Mumbai", (
        "mumbai", "navi mumbai", "thane", "andheri", "powai", "bandra", "bkc",
        "lower parel", "goregaon", "malad", "airoli", "vikhroli", "worli", "nariman point",
    )),
    ("Pune", (
        "pune", "hinjewadi", "magarpatta", "kharadi", "baner", "wakad",
        "viman nagar", "yerwada", "hadapsar", "pimpri", "chinchwad",
    )),
    ("Chennai", (
        "chennai", "tidel park", "guindy", "ambattur", "sholinganallur",
        "perungudi", "taramani", "velachery", "siruseri", "tamil nadu",
    )),
    ("NCR", (
        "delhi", "new delhi", "gurugram", "gurgaon", "noida", "greater noida",
        "faridabad", "ghaziabad", "ncr", "cyber city", "aerocity",
    )),
    ("Kolkata", ("kolkata", "calcutta", "salt lake", "new town", "rajarhat")),
    ("Ahmedabad", ("ahmedabad", "gandhinagar", "gift city")),
    ("Kochi", ("kochi", "cochin", "infopark", "kakkanad")),
    ("Jaipur", ("jaipur",)),
    ("Chandigarh", ("chandigarh", "mohali", "panchkula")),
    ("Indore", ("indore",)),
    ("Coimbatore", ("coimbatore",)),
    ("Thiruvananthapuram", ("thiruvananthapuram", "trivandrum", "technopark")),
]

# Non-Indian city/country tokens that must never be coerced into an Indian city pin
NON_INDIA_LOCATION_RE = re.compile(
    r"\b(dubai|abu dhabi|uae|united arab emirates|riyadh|saudi|qatar|doha|london|uk|united kingdom|"
    r"new york|san francisco|seattle|austin|boston|chicago|california|texas|usa|united states|"
    r"toronto|vancouver|canada|singapore|berlin|munich|germany|amsterdam|netherlands|paris|france|"
    r"sydney|melbourne|australia|tokyo|japan|dublin|ireland|warsaw|poland|mexico|brazil)\b",
    re.IGNORECASE,
)

# Internal source & location tokens that must NEVER appear inside job skill tags
FORBIDDEN_SKILL_TOKENS: set[str] = {
    "linkedin_guest", "linkedin", "adzuna", "jooble", "jsearch", "workday", "ats",
    "oracle_hcm", "eightfold", "amazon", "remote_boards", "remotive", "jobicy",
    "himalayas", "arbeitnow", "greenhouse", "lever", "ashby", "smartrecruiters",
    "hitec city", "gachibowli", "financial district", "madhapur", "kondapur",
    "balanagar ida", "begumpet", "banjara hills", "uppal", "genome valley",
    "hyderabad", "bengaluru", "bangalore", "pune", "chennai", "mumbai", "ncr",
    "delhi", "india", "remote", "location unconfirmed",
}


def resolve_job_location(raw_location: str, requested_city: str = "") -> tuple[str, bool]:
    """Validate a job's own location string against known cities.

    Returns `(resolved_city, location_confirmed)`:
    - If `raw_location` explicitly matches a known city (even if different from `requested_city`,
      e.g. a Mumbai job returned during a Hyderabad query), returns `(matched_city, True)`.
    - If `raw_location` is empty, generic ("India", "Remote"), or names a non-Indian location
      without an Indian city, returns `("Location unconfirmed", False)`.
    """
    loc = (raw_location or "").strip()
    if not loc:
        return ("Location unconfirmed", False)

    loc_lower = loc.lower()
    matched_cities: list[str] = []
    for canonical_city, keywords in CITY_LOCATION_KEYWORDS:
        for kw in keywords:
            if re.search(rf"\b{re.escape(kw)}\b", loc_lower):
                matched_cities.append(canonical_city)
                break

    if matched_cities:
        # If the job lists multiple Indian cities and one matches the requested city, prefer that one
        req_norm = (requested_city or "").strip().lower()
        for c in matched_cities:
            if c.lower() == req_norm:
                return (c, True)
        return (matched_cities[0], True)

    # Explicitly foreign or generic ("India", "Remote", "Anywhere", etc.) -> unconfirmed
    if NON_INDIA_LOCATION_RE.search(loc_lower):
        return ("Location unconfirmed", False)
    return ("Location unconfirmed", False)


def sanitize_skills(skills: list[str]) -> list[str]:
    """Ensure skill tags contain real skills only (no internal source names or city/hub names)."""
    cleaned: list[str] = []
    seen: set[str] = set()
    for raw in skills or []:
        token = (raw or "").strip()
        if not token:
            continue
        low = token.lower()
        if low in FORBIDDEN_SKILL_TOKENS or "linkedin_guest" in low or "_guest" in low:
            continue
        if low not in seen:
            seen.add(low)
            cleaned.append(token)
    return cleaned[:6]


def parse_posted_at_iso(raw_posted: Optional[str]) -> Optional[str]:
    """Parse an ISO-8601 / RFC date string into UTC ISO timestamp when available."""
    if not raw_posted:
        return None
    val = str(raw_posted).strip()
    if not val:
        return None
    from datetime import datetime, timezone

    try:
        dt = datetime.fromisoformat(val.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).isoformat()
    except ValueError:
        return None

LEGAL_SUFFIX_RE = re.compile(
    r"\b(private|pvt|limited|ltd|inc|llc|corp|corporation|india|technologies|solutions|services|software)\b\.?",
    re.IGNORECASE,
)

# Canonical Hyderabad MNC alias & exact campus registry:
# Merges aggregator entity variants (e.g. "ADCI HYD 13 SEZ" + "Amazon Web Services" -> "Amazon")
# and pins major employers to their real Hyderabad campuses.
CANONICAL_HYDERABAD_COMPANIES: list[dict[str, object]] = [
    {"canonical": "Amazon", "short_code": "AZ", "sector": "IT", "hub": "Gachibowli", "address": "Amazon HYD13 Campus, Financial District, Nanakramguda, Hyderabad", "lat": 17.4162, "lng": 78.3404, "aliases": ["amazon", "adci hyd", "amazon web services", "amazon dev center", "amazon development"]},
    {"canonical": "Microsoft", "short_code": "MS", "sector": "IT", "hub": "Gachibowli", "address": "Microsoft India (IDC), ISB Road, Gachibowli, Hyderabad", "lat": 17.4310, "lng": 78.3428, "aliases": ["microsoft"]},
    {"canonical": "Google", "short_code": "GG", "sector": "IT", "hub": "Gachibowli", "address": "Google Campus, Kondapur–Gachibowli Corridor, Hyderabad", "lat": 17.4408, "lng": 78.3568, "aliases": ["google"]},
    {"canonical": "Wipro", "short_code": "WI", "sector": "IT", "hub": "Gachibowli", "address": "Wipro Campus, Wipro Circle, Gachibowli, Hyderabad", "lat": 17.4239, "lng": 78.3435, "aliases": ["wipro"]},
    {"canonical": "Infosys", "short_code": "IN", "sector": "IT", "hub": "Gachibowli", "address": "Infosys SEZ Campus, Gachibowli / Pocharam, Hyderabad", "lat": 17.4355, "lng": 78.3489, "aliases": ["infosys"]},
    {"canonical": "Tata Consultancy Services (TCS)", "short_code": "TC", "sector": "IT", "hub": "HITEC City", "address": "TCS Deccan Park & Synergy Park, HITEC City / Gachibowli, Hyderabad", "lat": 17.4438, "lng": 78.3772, "aliases": ["tata consultancy", "tcs"]},
    {"canonical": "Deloitte", "short_code": "DL", "sector": "IT", "hub": "HITEC City", "address": "Deloitte Towers, Meenakshi Tech Park, HITEC City, Hyderabad", "lat": 17.4484, "lng": 78.3761, "aliases": ["deloitte"]},
    {"canonical": "Accenture", "short_code": "AC", "sector": "IT", "hub": "HITEC City", "address": "Accenture Campus, Mindspace / Madhapur, HITEC City, Hyderabad", "lat": 17.4418, "lng": 78.3802, "aliases": ["accenture"]},
    {"canonical": "Cognizant", "short_code": "CT", "sector": "IT", "hub": "Gachibowli", "address": "Cognizant Campus, DLF Cyber City, Gachibowli, Hyderabad", "lat": 17.4465, "lng": 78.3565, "aliases": ["cognizant"]},
    {"canonical": "Capgemini", "short_code": "CG", "sector": "IT", "hub": "Financial District", "address": "Capgemini Campus, Financial District, Nanakramguda, Hyderabad", "lat": 17.4188, "lng": 78.3460, "aliases": ["capgemini"]},
    {"canonical": "Tech Mahindra", "short_code": "TM", "sector": "IT", "hub": "HITEC City", "address": "Tech Mahindra Infocity, Madhapur, HITEC City, Hyderabad", "lat": 17.4496, "lng": 78.3872, "aliases": ["tech mahindra"]},
    {"canonical": "HCLTech", "short_code": "HC", "sector": "IT", "hub": "HITEC City", "address": "HCLTech Campus, Phoenix / Madhapur, HITEC City, Hyderabad", "lat": 17.4462, "lng": 78.3854, "aliases": ["hcltech", "hcl technologies", "hcl"]},
    {"canonical": "Oracle India", "short_code": "OR", "sector": "IT", "hub": "HITEC City", "address": "Oracle Campus, Cyber Gateway, Madhapur, HITEC City, Hyderabad", "lat": 17.4435, "lng": 78.3826, "aliases": ["oracle"]},
    {"canonical": "Qualcomm", "short_code": "QC", "sector": "IT", "hub": "Gachibowli", "address": "Qualcomm Campus, Mindspace–Gachibowli, Hyderabad", "lat": 17.4328, "lng": 78.3665, "aliases": ["qualcomm"]},
    {"canonical": "ServiceNow", "short_code": "SN", "sector": "IT", "hub": "HITEC City", "address": "ServiceNow, Knowledge City, HITEC City, Hyderabad", "lat": 17.4368, "lng": 78.3792, "aliases": ["servicenow"]},
    {"canonical": "Salesforce", "short_code": "SF", "sector": "IT", "hub": "HITEC City", "address": "Salesforce, Divyasree Orion, Raidurgam, HITEC City, Hyderabad", "lat": 17.4415, "lng": 78.3775, "aliases": ["salesforce"]},
    {"canonical": "JPMorgan Chase", "short_code": "JP", "sector": "IT", "hub": "HITEC City", "address": "JPMorgan Chase Towers, Knowledge City, Madhapur, Hyderabad", "lat": 17.4358, "lng": 78.3772, "aliases": ["jpmorgan", "jp morgan", "j.p. morgan"]},
    {"canonical": "Wells Fargo", "short_code": "WF", "sector": "IT", "hub": "Gachibowli", "address": "Wells Fargo Center, Divyasree NSL, Gachibowli, Hyderabad", "lat": 17.4285, "lng": 78.3472, "aliases": ["wells fargo"]},
    {"canonical": "Novartis", "short_code": "NV", "sector": "Non-IT", "hub": "HITEC City", "address": "Novartis Healthcare, Knowledge City, HITEC City, Hyderabad", "lat": 17.4392, "lng": 78.3742, "aliases": ["novartis"]},
    {"canonical": "Dr. Reddy's Laboratories", "short_code": "DR", "sector": "Non-IT", "hub": "Gachibowli", "address": "Dr. Reddy's IPDO R&D, Gachibowli–Bachupally, Hyderabad", "lat": 17.4245, "lng": 78.3515, "aliases": ["dr. reddy", "dr reddy"]},
    {"canonical": "IBM", "short_code": "IB", "sector": "IT", "hub": "HITEC City", "address": "IBM India, Mindspace IT Park, HITEC City, Hyderabad", "lat": 17.4424, "lng": 78.3818, "aliases": ["ibm"]},
    {"canonical": "HSBC", "short_code": "HS", "sector": "IT", "hub": "HITEC City", "address": "HSBC Technology India, Madhapur, HITEC City, Hyderabad", "lat": 17.4478, "lng": 78.3842, "aliases": ["hsbc"]},
    {"canonical": "Genpact", "short_code": "GP", "sector": "IT", "hub": "Uppal", "address": "Genpact Campus, Uppal Industrial Area, Hyderabad", "lat": 17.4022, "lng": 78.5592, "aliases": ["genpact"]},
    {"canonical": "Cyient", "short_code": "CY", "sector": "Non-IT", "hub": "HITEC City", "address": "Cyient HQ, Infocity, Madhapur, HITEC City, Hyderabad", "lat": 17.4530, "lng": 78.3845, "aliases": ["cyient"]},
]


def match_canonical_hyderabad_company(name: str, city: str) -> Optional[dict[str, object]]:
    if city.lower() != "hyderabad":
        return None
    lowered = name.lower().strip()
    for entry in CANONICAL_HYDERABAD_COMPANIES:
        aliases = entry["aliases"]
        if isinstance(aliases, list):
            for alias in aliases:
                if re.search(rf"\b{re.escape(alias)}\b", lowered):
                    return entry
    return None


@dataclass
class ResolvedJob:
    id: str
    company_id: str
    fingerprint: str
    intake_type: str  # 'fresher' | 'internship' | 'walk_in' | 'experienced'
    category: str  # 'Fresher' | 'Internship' | 'Walk-In' | 'Experienced'
    title: str
    compensation: str
    batch_or_duration: str
    work_mode: str
    skills: list[str]
    posted_ago: str
    apply_url: str
    source: str
    source_tier: str
    source_list: list[str] = field(default_factory=list)
    duplicate_hits: int = 0
    last_seen_sync_id: Optional[str] = None
    application_deadline: Optional[str] = None
    posted_at: Optional[str] = None
    location_confirmed: bool = True
    raw_location: str = ""


def compute_job_fingerprint(company_id: str, title: str, city: str) -> str:
    """Deterministic SHA-256 of company_id + normalized_title + normalized_city."""
    norm_title = re.sub(r"[^a-z0-9]+", " ", (title or "").lower()).strip()
    norm_city = re.sub(r"[^a-z0-9]+", " ", (city or "").lower()).strip()
    payload = f"{company_id}|{norm_title}|{norm_city}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


@dataclass
class ResolvedCompany:
    id: str
    name: str
    short_code: str
    sector: SectorType
    industry: str
    city: str
    hub: str
    address: str
    lat: float
    lng: float
    careers_url: str
    tagline: str
    sources: set[str] = field(default_factory=set)
    fresher_count: int = 0
    intern_count: int = 0
    jobs: list[ResolvedJob] = field(default_factory=list)


def normalize_company_key(name: str, city: str = "") -> str:
    canonical = match_canonical_hyderabad_company(name, city)
    if canonical is not None:
        return slugify(str(canonical["canonical"]))
    cleaned = LEGAL_SUFFIX_RE.sub(" ", name.lower())
    cleaned = re.sub(r"[^a-z0-9]+", " ", cleaned).strip()
    return cleaned or slugify(name)


# Known generic city-center coordinates returned by aggregators (e.g. Adzuna)
# when a job listing has no street-level address.
GENERIC_CITY_CENTROIDS: list[tuple[float, float]] = [
    (17.40275, 78.50806),  # Adzuna generic Hyderabad centroid
    (17.38504, 78.48667),  # OSM generic Hyderabad center
    (17.38256, 78.51234),  # Adzuna secondary Hyderabad centroid
    (17.38848, 78.47170),  # Adzuna tertiary Hyderabad centroid
]


def _is_generic_centroid(lat: float, lng: float) -> bool:
    for c_lat, c_lng in GENERIC_CITY_CENTROIDS:
        if abs(lat - c_lat) < 0.003 and abs(lng - c_lng) < 0.003:
            return True
    return False


def _deterministic_jitter(key: str, base_lat: float, base_lng: float, radius_deg: float = 0.016) -> tuple[float, float]:
    """Spread unmapped companies neatly around a hub so pins remain clickable."""
    digest = int(hashlib.sha1(key.encode("utf-8")).hexdigest()[:8], 16)
    angle = (digest % 360) * (math.pi / 180.0)
    dist = (((digest >> 9) % 100) / 100.0) * radius_deg + 0.0022
    return (
        round(base_lat + math.sin(angle) * dist, 5),
        round(base_lng + math.cos(angle) * dist, 5),
    )


def infer_hub_and_coords(
    company_id: str,
    city: str,
    location_text: str,
    hub_hint: Optional[str],
    lat: Optional[float],
    lng: Optional[float],
) -> tuple[str, float, float]:
    # Only trust explicit coordinates when they are NOT a generic city centroid
    if lat is not None and lng is not None and not _is_generic_centroid(float(lat), float(lng)):
        return (hub_hint or city, float(lat), float(lng))

    if city.lower() == "hyderabad":
        loc_lower = (location_text or "").lower()
        for hub_name, (h_lat, h_lng) in HYDERABAD_HUBS.items():
            if hub_name.lower() in loc_lower or (hub_hint and hub_name.lower() == hub_hint.lower()):
                j_lat, j_lng = _deterministic_jitter(company_id, h_lat, h_lng, radius_deg=0.011)
                return (hub_name, j_lat, j_lng)

        # Distribute unmapped Hyderabad companies across real IT/industrial corridors
        corridors = ["HITEC City", "Gachibowli", "Financial District", "Madhapur", "Kondapur", "Begumpet", "Banjara Hills"]
        idx = int(hashlib.sha1(company_id.encode("utf-8")).hexdigest()[:4], 16) % len(corridors)
        chosen_hub = corridors[idx]
        h_lat, h_lng = HYDERABAD_HUBS[chosen_hub]
        j_lat, j_lng = _deterministic_jitter(company_id, h_lat, h_lng, radius_deg=0.014)
        return (chosen_hub, j_lat, j_lng)

    c_lat, c_lng = CITY_DEFAULT_CENTERS.get(city.lower(), (17.44, 78.38))
    j_lat, j_lng = _deterministic_jitter(company_id, c_lat, c_lng, radius_deg=0.015)
    return (hub_hint or city, j_lat, j_lng)


def resolve_records(
    raw_jobs: list[RawJobRecord],
    sync_run_id: Optional[str] = None,
) -> list[ResolvedCompany]:
    """Group, canonicalize, classify, and deduplicate raw jobs across all handlers.

    Enforces strict location matching: a job is grouped into a city ONLY if its own
    location text matches that city. Unclear/generic/foreign locations are routed into
    a separate 'Location unconfirmed' bucket instead of being pinned in HITEC City.
    """
    grouped: dict[str, list[tuple[RawJobRecord, str, bool]]] = {}
    for rec in raw_jobs:
        resolved_city, location_confirmed = resolve_job_location(rec.location, rec.city)
        comp_key = f"{normalize_company_key(rec.company_name, resolved_city)}::{resolved_city.lower()}"
        grouped.setdefault(comp_key, []).append((rec, resolved_city, location_confirmed))

    resolved_companies: list[ResolvedCompany] = []

    for comp_key, entries in grouped.items():
        records = [e[0] for e in entries]
        city = entries[0][1]
        company_loc_confirmed = any(e[2] for e in entries)
        # Pick the richest display name & metadata (preferring canonical MNC campus entry)
        primary = records[0]
        canonical = match_canonical_hyderabad_company(primary.company_name, city) if company_loc_confirmed else None
        display_name = (
            str(canonical["canonical"])
            if canonical is not None
            else max((r.company_name for r in records), key=len)
        )
        company_id = slugify(f"{normalize_company_key(display_name, city)}-{city}")

        explicit_lat = (
            float(canonical["lat"])
            if canonical is not None
            else (next((r.lat for r in records if r.lat is not None), None) if company_loc_confirmed else None)
        )
        explicit_lng = (
            float(canonical["lng"])
            if canonical is not None
            else (next((r.lng for r in records if r.lng is not None), None) if company_loc_confirmed else None)
        )
        hub_hint = (
            str(canonical["hub"])
            if canonical is not None
            else (next((r.hub_hint for r in records if r.hub_hint), None) if company_loc_confirmed else "Unconfirmed")
        )
        address_hint = (
            str(canonical["address"])
            if canonical is not None
            else (next((r.address_hint for r in records if r.address_hint), None) if company_loc_confirmed else "Location unconfirmed")
        )
        industry = next((r.company_industry for r in records if r.company_industry), None) or "Technology & Services"
        sector_hint = (
            str(canonical["sector"])
            if canonical is not None
            else next((r.company_sector_hint for r in records if r.company_sector_hint), None)
        )
        short_code = (
            str(canonical["short_code"])
            if canonical is not None
            else make_short_code(display_name)
        )
        careers_url = next((r.company_website for r in records if r.company_website), None) or primary.apply_url

        if company_loc_confirmed:
            hub, lat, lng = infer_hub_and_coords(
                company_id=company_id,
                city=city,
                location_text=primary.location,
                hub_hint=hub_hint,
                lat=explicit_lat,
                lng=explicit_lng,
            )
        else:
            hub = "Location unconfirmed"
            lat, lng = CITY_DEFAULT_CENTERS["location unconfirmed"]

        sector = classify_sector(
            company_name=display_name,
            industry=industry,
            sample_titles=[r.title for r in records],
            hint=sector_hint,
        )

        # Deterministic SHA-256 deduplication & priority merging across sources
        # Priority: ATS_DIRECT (4) > WORKDAY_PORTAL (3) > AGGREGATOR_API (2) > LINKEDIN_GUEST (1)
        from workers.handlers.base import SOURCE_TIER_PRIORITY

        jobs_by_fp: dict[str, ResolvedJob] = {}
        sources: set[str] = set()

        for rec, rec_city, rec_loc_confirmed in entries:
            sources.add(rec.source)
            title_norm = re.sub(r"[^a-z0-9]+", " ", rec.title.lower()).strip()
            if not title_norm:
                continue

            fp = compute_job_fingerprint(company_id, rec.title, rec_city)
            rec_tier = rec.source_tier or "ATS_DIRECT"
            rec_priority = SOURCE_TIER_PRIORITY.get(rec_tier, 0)

            category = classify_job(rec.title, rec.description)
            intake_type_map = {
                "Fresher": "fresher",
                "Internship": "internship",
                "Walk-In": "walk_in",
                "Experienced": "experienced",
            }
            intake_type = intake_type_map.get(category, "experienced")
            work_mode = rec.work_mode or infer_work_mode(rec.location, rec.description)
            # Clean output: skill tags must contain real skills ONLY (never hub or source names)
            raw_skills = rec.skills_hint or extract_skills(rec.title, rec.description)
            skills = sanitize_skills(raw_skills)
            comp_label = rec.compensation or category
            batch_label = (
                "Walk-In Drive"
                if category == "Walk-In"
                else ("2025 / 2026" if category in ("Fresher", "Internship") else "Experienced")
            )
            posted_at_iso = parse_posted_at_iso(rec.posted_at)

            existing = jobs_by_fp.get(fp)
            if existing is not None:
                # Duplicate detected across sources — merge instead of creating duplicate row
                existing.duplicate_hits += 1
                if rec_tier not in existing.source_list:
                    existing.source_list.append(rec_tier)
                    existing.source_list.sort(
                        key=lambda t: SOURCE_TIER_PRIORITY.get(t, 0), reverse=True
                    )

                existing_priority = SOURCE_TIER_PRIORITY.get(existing.source_tier, 0)
                # Priority rule: preserve highest-trust apply_url & source_tier
                if rec_priority > existing_priority and rec.apply_url:
                    existing.apply_url = rec.apply_url
                    existing.source_tier = rec_tier
                    existing.source = rec.source
                elif not existing.apply_url and rec.apply_url:
                    existing.apply_url = rec.apply_url

                # Enrich compensation/skills/posted_at if missing on existing
                if existing.compensation in ("Fresher", "Experienced", "Internship", "Walk-In") and rec.compensation:
                    existing.compensation = rec.compensation
                existing.skills = sanitize_skills([*existing.skills, *skills])
                if not existing.posted_at and posted_at_iso:
                    existing.posted_at = posted_at_iso
                if not existing.application_deadline and rec.application_deadline:
                    existing.application_deadline = rec.application_deadline
                continue

            jobs_by_fp[fp] = ResolvedJob(
                id=f"job-{fp[:16]}",
                company_id=company_id,
                fingerprint=fp,
                intake_type=intake_type,
                category=category,
                title=rec.title,
                compensation=comp_label,
                batch_or_duration=batch_label,
                work_mode=work_mode,
                skills=skills,
                posted_ago=rec.posted_at or "Recently listed",
                apply_url=rec.apply_url,
                source=rec.source,
                source_tier=rec_tier,
                source_list=[rec_tier],
                duplicate_hits=0,
                last_seen_sync_id=sync_run_id,
                application_deadline=rec.application_deadline,
                posted_at=posted_at_iso,
                location_confirmed=rec_loc_confirmed,
                raw_location=(rec.location or "").strip(),
            )

        resolved_jobs = list(jobs_by_fp.values())
        if not resolved_jobs:
            continue

        fresher_count = sum(1 for j in resolved_jobs if j.intake_type in ("fresher", "walk_in"))
        intern_count = sum(1 for j in resolved_jobs if j.intake_type == "internship")

        clean_tagline = (
            f"Active openings in {city} across {industry}."
            if company_loc_confirmed
            else f"Openings with unconfirmed location across {industry}."
        )

        resolved_companies.append(
            ResolvedCompany(
                id=company_id,
                name=display_name,
                short_code=short_code,
                sector=sector,
                industry=industry,
                city=city,
                hub=hub,
                address=address_hint or f"{hub}, {city}",
                lat=lat,
                lng=lng,
                careers_url=careers_url,
                tagline=clean_tagline,
                sources=sources,
                fresher_count=fresher_count,
                intern_count=intern_count,
                jobs=resolved_jobs,
            )
        )

    resolved_companies.sort(key=lambda c: len(c.jobs), reverse=True)
    return resolved_companies
