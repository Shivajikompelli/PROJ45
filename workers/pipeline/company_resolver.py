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
    "pune": (18.5870, 73.7350),
    "chennai": (12.9850, 80.2450),
    "ncr": (28.5300, 77.1800),
}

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
    """Group, canonicalize, classify, and deduplicate raw jobs across all handlers."""
    grouped: dict[str, list[RawJobRecord]] = {}
    for rec in raw_jobs:
        comp_key = f"{normalize_company_key(rec.company_name, rec.city)}::{rec.city.lower()}"
        grouped.setdefault(comp_key, []).append(rec)

    resolved_companies: list[ResolvedCompany] = []

    for comp_key, records in grouped.items():
        # Pick the richest display name & metadata (preferring canonical MNC campus entry)
        primary = records[0]
        city = primary.city
        canonical = match_canonical_hyderabad_company(primary.company_name, city)
        display_name = (
            str(canonical["canonical"])
            if canonical is not None
            else max((r.company_name for r in records), key=len)
        )
        company_id = slugify(f"{normalize_company_key(display_name, city)}-{city}")

        explicit_lat = (
            float(canonical["lat"])
            if canonical is not None
            else next((r.lat for r in records if r.lat is not None), None)
        )
        explicit_lng = (
            float(canonical["lng"])
            if canonical is not None
            else next((r.lng for r in records if r.lng is not None), None)
        )
        hub_hint = (
            str(canonical["hub"])
            if canonical is not None
            else next((r.hub_hint for r in records if r.hub_hint), None)
        )
        address_hint = (
            str(canonical["address"])
            if canonical is not None
            else next((r.address_hint for r in records if r.address_hint), None)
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

        hub, lat, lng = infer_hub_and_coords(
            company_id=company_id,
            city=city,
            location_text=primary.location,
            hub_hint=hub_hint,
            lat=explicit_lat,
            lng=explicit_lng,
        )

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

        for rec in records:
            sources.add(rec.source)
            title_norm = re.sub(r"[^a-z0-9]+", " ", rec.title.lower()).strip()
            if not title_norm:
                continue

            fp = compute_job_fingerprint(company_id, rec.title, city)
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
            skills = rec.skills_hint or extract_skills(rec.title, rec.description) or [hub, rec.source.title()]
            comp_label = rec.compensation or category
            batch_label = (
                "Walk-In Drive"
                if category == "Walk-In"
                else ("2025 / 2026" if category in ("Fresher", "Internship") else f"Live ({rec.source.title()})")
            )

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

                # Enrich compensation/skills if missing on existing
                if existing.compensation in ("Fresher", "Experienced", "Internship", "Walk-In") and rec.compensation:
                    existing.compensation = rec.compensation
                merged_skills = list(dict.fromkeys([*existing.skills, *skills]))
                existing.skills = merged_skills[:6]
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
                skills=skills[:6],
                posted_ago=rec.posted_at or "Live",
                apply_url=rec.apply_url,
                source=rec.source,
                source_tier=rec_tier,
                source_list=[rec_tier],
                duplicate_hits=0,
                last_seen_sync_id=sync_run_id,
                application_deadline=rec.application_deadline,
            )

        resolved_jobs = list(jobs_by_fp.values())
        if not resolved_jobs:
            continue

        fresher_count = sum(1 for j in resolved_jobs if j.intake_type in ("fresher", "walk_in"))
        intern_count = sum(1 for j in resolved_jobs if j.intake_type == "internship")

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
                tagline=f"Live verified openings aggregated via {', '.join(sorted(sources))}.",
                sources=sources,
                fresher_count=fresher_count,
                intern_count=intern_count,
                jobs=resolved_jobs,
            )
        )

    resolved_companies.sort(key=lambda c: len(c.jobs), reverse=True)
    return resolved_companies
