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


@dataclass
class ResolvedJob:
    id: str
    company_id: str
    intake_type: str  # 'fresher' | 'internship'
    category: str  # 'Fresher' | 'Internship' | 'Walk-In' | 'Experienced'
    title: str
    compensation: str
    batch_or_duration: str
    work_mode: str
    skills: list[str]
    posted_ago: str
    apply_url: str
    source: str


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


def normalize_company_key(name: str) -> str:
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


def resolve_records(raw_jobs: list[RawJobRecord]) -> list[ResolvedCompany]:
    """Group, canonicalize, classify, and deduplicate raw jobs across all handlers."""
    grouped: dict[str, list[RawJobRecord]] = {}
    for rec in raw_jobs:
        comp_key = f"{normalize_company_key(rec.company_name)}::{rec.city.lower()}"
        grouped.setdefault(comp_key, []).append(rec)

    resolved_companies: list[ResolvedCompany] = []

    for comp_key, records in grouped.items():
        # Pick the richest display name & metadata
        primary = records[0]
        display_name = max((r.company_name for r in records), key=len)
        city = primary.city
        company_id = slugify(f"{normalize_company_key(display_name)}-{city}")

        explicit_lat = next((r.lat for r in records if r.lat is not None), None)
        explicit_lng = next((r.lng for r in records if r.lng is not None), None)
        hub_hint = next((r.hub_hint for r in records if r.hub_hint), None)
        address_hint = next((r.address_hint for r in records if r.address_hint), None)
        industry = next((r.company_industry for r in records if r.company_industry), None) or "Technology & Services"
        sector_hint = next((r.company_sector_hint for r in records if r.company_sector_hint), None)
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

        # Deduplicate jobs per company by normalized title
        seen_titles: set[str] = set()
        resolved_jobs: list[ResolvedJob] = []
        fresher_count = 0
        intern_count = 0
        sources: set[str] = set()

        for rec in records:
            sources.add(rec.source)
            title_norm = re.sub(r"[^a-z0-9]+", " ", rec.title.lower()).strip()
            if not title_norm or title_norm in seen_titles:
                continue
            seen_titles.add(title_norm)

            category = classify_job(rec.title, rec.description)
            if category in ("Fresher", "Walk-In"):
                fresher_count += 1
            elif category == "Internship":
                intern_count += 1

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

            job_hash = hashlib.sha1(f"{company_id}:{title_norm}".encode("utf-8")).hexdigest()[:10]
            resolved_jobs.append(
                ResolvedJob(
                    id=f"{slugify(rec.source)[:10]}-{job_hash}",
                    company_id=company_id,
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
                )
            )

        if not resolved_jobs:
            continue

        resolved_companies.append(
            ResolvedCompany(
                id=company_id,
                name=display_name,
                short_code=make_short_code(display_name),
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
