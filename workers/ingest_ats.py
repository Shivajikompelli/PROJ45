"""ATS Job Ingestion Worker for HireRadar.

Reads `companies_seed.json`, fetches live job postings from public Greenhouse,
Lever, and Ashby JSON endpoints, classifies postings into:
  - Fresher
  - Internship
  - Walk-In
  - Experienced
and updates `fresher_count`, `intern_count`, and `job_intakes` in Supabase.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal, Optional

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from workers.config import (
    DEFAULT_SEED_PATH,
    configure_logging,
    get_supabase_client,
    make_short_code,
    slugify,
    to_ewkt_point,
)

JobCategory = Literal["Fresher", "Internship", "Walk-In", "Experienced"]

GREENHOUSE_URL = "https://boards-api.greenhouse.io/v1/boards/{slug}/jobs"
LEVER_URL = "https://api.lever.co/v0/postings/{slug}?mode=json"
ASHBY_URL = "https://api.ashbyhq.com/posting-api/job-board/{slug}?includeCompensation=true"
SMARTRECRUITERS_URL = "https://api.smartrecruiters.com/v1/companies/{slug}/postings?limit=100"

USER_AGENT = "HireRadarBot/1.0 (+https://github.com/Shivajikompelli/PROJ45)"

# Classification regex rules (order matters: Walk-In -> Internship -> Fresher -> Experienced)
WALKIN_RE = re.compile(
    r"\b(walk[\s-]?in|off[\s-]?campus\s+drive|mega\s+drive|campus\s+drive|recruitment\s+drive)\b",
    re.IGNORECASE,
)
INTERNSHIP_RE = re.compile(
    r"\b(intern(ship|s)?|co[\s-]?op|summer\s+analyst|winter\s+analyst|apprentice|step\s+intern|student\s+trainee)\b",
    re.IGNORECASE,
)
SENIOR_EXCLUSION_RE = re.compile(
    r"\b(senior|sr\.?|staff|principal|lead|manager|director|vp|head\s+of|architect|distinguished|fellow|iii|iv|v|sde[\s-]?[23]|l[5-9])\b",
    re.IGNORECASE,
)
FRESHER_TITLE_RE = re.compile(
    r"\b(fresher|new\s+grad(uate)?|university\s+grad(uate)?|campus\s+hire|graduate\s+engineer(\s+trainee)?|"
    r"get\b|entry[\s-]?level|junior|jr\.?|associate\s+(software|engineer|analyst|developer|consultant)|"
    r"sde[\s-]?1|sde[\s-]?i\b|software\s+engineer\s+i\b|engineer\s+trainee|management\s+trainee|l3\b|p30\b)\b",
    re.IGNORECASE,
)
ZERO_TO_ONE_EXP_RE = re.compile(
    r"\b(0\s*[-–to]+\s*[12]\s*\+?\s*(?:yrs?|years?)|0\s*(?:yrs?|years?)\s+of\s+experience|fresh\s+graduates?)\b",
    re.IGNORECASE,
)
EXPERIENCED_EXP_RE = re.compile(
    r"\b([3-9]|1[0-9])\s*\+?\s*(?:yrs?|years?)\s+(?:of\s+)?experience\b",
    re.IGNORECASE,
)
HTML_TAG_RE = re.compile(r"<[^>]+>")


@dataclass
class NormalizedJob:
    external_id: str
    title: str
    location: str
    work_mode: str
    apply_url: str
    description_text: str
    category: JobCategory
    skills: list[str]


SKILL_KEYWORDS = [
    "Python",
    "Java",
    "TypeScript",
    "JavaScript",
    "React",
    "Go",
    "C++",
    "C#",
    "Rust",
    "SQL",
    "PostgreSQL",
    "Kubernetes",
    "AWS",
    "GCP",
    "Azure",
    "Kafka",
    "PyTorch",
    "Node.js",
    "Spring Boot",
    "Embedded C",
    "CATIA",
    "ANSYS",
    "MATLAB",
    "VLSI",
    "Verilog",
]


def _http_get_json(url: str, timeout: float = 20.0) -> Any:
    """Fetch JSON via httpx if installed, falling back to stdlib urllib."""
    try:
        import httpx

        with httpx.Client(
            timeout=timeout,
            follow_redirects=True,
            headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
        ) as client:
            resp = client.get(url)
            resp.raise_for_status()
            return resp.json()
    except ImportError:
        req = urllib.request.Request(
            url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"}
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))


def strip_html(raw: str) -> str:
    if not raw:
        return ""
    return re.sub(r"\s+", " ", HTML_TAG_RE.sub(" ", raw)).strip()


def extract_skills(title: str, description: str) -> list[str]:
    blob = f"{title} {description}".lower()
    found = [s for s in SKILL_KEYWORDS if re.search(rf"\b{re.escape(s.lower())}\b", blob)]
    return found[:6]


def infer_work_mode(location: str, description: str) -> str:
    blob = f"{location} {description}".lower()
    if "remote" in blob:
        return "Remote"
    if "hybrid" in blob:
        return "Hybrid"
    return "Onsite"


def classify_job(title: str, description: str = "") -> JobCategory:
    """Classify an ATS job into Fresher, Internship, Walk-In, or Experienced."""
    clean_title = (title or "").strip()
    clean_desc = strip_html(description)[:3000]
    combined = f"{clean_title}\n{clean_desc}"

    if WALKIN_RE.search(combined):
        return "Walk-In"

    if INTERNSHIP_RE.search(clean_title):
        return "Internship"

    if not SENIOR_EXCLUSION_RE.search(clean_title):
        if FRESHER_TITLE_RE.search(clean_title):
            return "Fresher"
        if ZERO_TO_ONE_EXP_RE.search(clean_desc) and not EXPERIENCED_EXP_RE.search(clean_desc):
            return "Fresher"

    return "Experienced"


def fetch_greenhouse_jobs(slug: str) -> list[NormalizedJob]:
    payload = _http_get_json(f"{GREENHOUSE_URL.format(slug=slug)}?content=true")
    raw_jobs = payload.get("jobs", []) if isinstance(payload, dict) else []
    results: list[NormalizedJob] = []

    for job in raw_jobs:
        title = job.get("title", "")
        location = (job.get("location") or {}).get("name", "")
        desc = strip_html(job.get("content", ""))
        category = classify_job(title, desc)
        results.append(
            NormalizedJob(
                external_id=f"gh-{slug}-{job.get('id')}",
                title=title,
                location=location,
                work_mode=infer_work_mode(location, desc),
                apply_url=job.get("absolute_url", ""),
                description_text=desc,
                category=category,
                skills=extract_skills(title, desc),
            )
        )
    return results


def fetch_lever_jobs(slug: str) -> list[NormalizedJob]:
    payload = _http_get_json(LEVER_URL.format(slug=slug))
    raw_jobs = payload if isinstance(payload, list) else []
    results: list[NormalizedJob] = []

    for job in raw_jobs:
        title = job.get("text", "")
        categories = job.get("categories") or {}
        location = categories.get("location", "")
        desc = strip_html(job.get("descriptionPlain") or job.get("description") or "")
        category = classify_job(title, desc)
        results.append(
            NormalizedJob(
                external_id=f"lv-{slug}-{job.get('id')}",
                title=title,
                location=location,
                work_mode=infer_work_mode(location, desc),
                apply_url=job.get("hostedUrl") or job.get("applyUrl") or "",
                description_text=desc,
                category=category,
                skills=extract_skills(title, desc),
            )
        )
    return results


def fetch_ashby_jobs(slug: str) -> list[NormalizedJob]:
    payload = _http_get_json(ASHBY_URL.format(slug=slug))
    raw_jobs = payload.get("jobs", []) if isinstance(payload, dict) else []
    results: list[NormalizedJob] = []

    for job in raw_jobs:
        title = job.get("title", "")
        location = job.get("location", "")
        if isinstance(location, dict):
            location = location.get("name", "")
        desc = strip_html(job.get("descriptionPlain") or job.get("descriptionHtml") or "")
        category = classify_job(title, desc)
        raw_id = job.get("id") or hashlib.sha1(f"{slug}:{title}".encode()).hexdigest()[:12]
        results.append(
            NormalizedJob(
                external_id=f"ab-{slug}-{raw_id}",
                title=title,
                location=str(location),
                work_mode=infer_work_mode(str(location), desc),
                apply_url=job.get("jobUrl") or job.get("applyUrl") or "",
                description_text=desc,
                category=category,
                skills=extract_skills(title, desc),
            )
        )
    return results


def fetch_smartrecruiters_jobs(slug: str, city_hint: Optional[str] = None) -> list[NormalizedJob]:
    url = SMARTRECRUITERS_URL.format(slug=slug)
    if city_hint:
        url = f"{url}&q={city_hint}"
    payload = _http_get_json(url)
    raw_jobs = payload.get("content", []) if isinstance(payload, dict) else []
    results: list[NormalizedJob] = []

    for job in raw_jobs:
        title = job.get("name", "")
        loc_obj = job.get("location") or {}
        city = loc_obj.get("city", "")
        country = loc_obj.get("country", "")
        location = ", ".join(p for p in [city, country.upper() if country else ""] if p)
        dept = (job.get("department") or {}).get("label", "")
        exp_level = (job.get("experienceLevel") or {}).get("label", "")
        desc = f"{dept} {exp_level}".strip()
        category = classify_job(title, desc)
        job_id = job.get("id") or hashlib.sha1(f"{slug}:{title}".encode()).hexdigest()[:12]
        apply_url = f"https://jobs.smartrecruiters.com/{slug}/{job_id}"
        results.append(
            NormalizedJob(
                external_id=f"sr-{slug}-{job_id}",
                title=title,
                location=location,
                work_mode="Remote" if loc_obj.get("remote") else ("Hybrid" if loc_obj.get("hybrid") else "Onsite"),
                apply_url=apply_url,
                description_text=desc,
                category=category,
                skills=extract_skills(title, desc),
            )
        )
    return results


ATS_FETCHERS = {
    "greenhouse": fetch_greenhouse_jobs,
    "lever": fetch_lever_jobs,
    "ashby": fetch_ashby_jobs,
    "smartrecruiters": fetch_smartrecruiters_jobs,
}


def load_companies_seed(seed_path: Path) -> list[dict[str, Any]]:
    with seed_path.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    if not isinstance(data, list):
        raise ValueError(f"Expected a JSON array in {seed_path}")
    return data


def filter_jobs_by_city(jobs: list[NormalizedJob], city: Optional[str]) -> list[NormalizedJob]:
    if not city:
        return jobs
    needle = city.strip().lower()
    aliases = {needle}
    if needle == "hyderabad":
        aliases.update({"telangana", "secunderabad", "madhapur", "gachibowli", "hitec"})
    elif needle in ("bengaluru", "bangalore"):
        aliases.update({"bengaluru", "bangalore"})
    return [j for j in jobs if any(a in (j.location or "").lower() for a in aliases)]


def sync_company_to_supabase(
    client: Any,
    company: dict[str, Any],
    jobs: list[NormalizedJob],
    fresher_count: int,
    intern_count: int,
    include_experienced: bool = True,
) -> None:
    company_id = company.get("id") or slugify(f"{company['name']}-{company['city']}")
    sector = company.get("sector_type", "IT")

    company_row = {
        "id": company_id,
        "name": company["name"],
        "short_code": company.get("short_code") or make_short_code(company["name"]),
        "sector": sector,
        "industry": company.get("industry") or ("Technology" if sector == "IT" else "Core Industry"),
        "city": company["city"],
        "hub": company.get("hub") or company["city"],
        "address": company.get("address") or f"{company.get('hub') or company['city']}, {company['city']}",
        "location": to_ewkt_point(float(company["lng"]), float(company["lat"])),
        "headcount_india": company.get("headcount_india") or "Verified Live ATS",
        "tier": company.get("tier") or "Tier-1 MNC",
        "careers_url": company.get("careers_url") or "",
        "tagline": company.get("tagline") or f"Live hiring roles synced from {company.get('ats_provider')} ATS.",
        "ats_provider": company.get("ats_provider"),
        "ats_slug": company.get("ats_slug"),
        "fresher_count": fresher_count,
        "intern_count": intern_count,
    }
    client.table("companies").upsert(company_row, on_conflict="id").execute()

    intake_rows: list[dict[str, Any]] = []
    for job in jobs:
        if not include_experienced and job.category not in ("Fresher", "Internship", "Walk-In"):
            continue
        intake_type = "internship" if job.category == "Internship" else "fresher"
        label = (
            "Walk-In Drive"
            if job.category == "Walk-In"
            else ("2025 / 2026" if job.category in ("Fresher", "Internship") else "Live Open Role")
        )
        intake_rows.append(
            {
                "id": slugify(job.external_id),
                "company_id": company_id,
                "intake_type": intake_type,
                "title": job.title,
                "compensation": job.category,
                "batch_or_duration": label,
                "work_mode": job.work_mode,
                "ppo_chance": "Performance-based" if intake_type == "internship" else None,
                "skills": job.skills or [company.get("hub") or company["city"]],
                "openings": 1,
                "posted_ago": "Live ATS",
                "apply_url": job.apply_url,
                "is_active": True,
            }
        )

    if intake_rows:
        client.table("job_intakes").upsert(intake_rows, on_conflict="id").execute()


def run(
    seed_path: Path = DEFAULT_SEED_PATH,
    dry_run: bool = False,
    limit: Optional[int] = None,
    city_filter: Optional[str] = None,
    replace_mock: bool = False,
) -> list[dict[str, Any]]:
    logger = configure_logging()
    companies = load_companies_seed(seed_path)
    if city_filter:
        companies = [c for c in companies if c.get("city", "").lower() == city_filter.lower()]
    if limit is not None:
        companies = companies[:limit]

    client = None if dry_run else get_supabase_client()
    if not dry_run and client is None:
        logger.warning("Supabase credentials not configured; running in dry-run mode.")

    if client is not None and replace_mock:
        logger.info("Clearing previous seeded records from Supabase before live sync...")
        client.table("job_intakes").delete().neq("id", "__none__").execute()
        client.table("tech_events").delete().neq("id", "__none__").execute()
        client.table("layoff_events").delete().neq("id", "__none__").execute()
        client.table("companies").delete().neq("id", "__none__").execute()

    summary: list[dict[str, Any]] = []

    for company in companies:
        provider = (company.get("ats_provider") or "").strip().lower()
        slug = (company.get("ats_slug") or "").strip()
        if not provider or not slug:
            logger.debug("Skipping %s (no ats_provider/ats_slug configured)", company.get("name"))
            continue

        fetcher = ATS_FETCHERS.get(provider)
        if not fetcher:
            logger.warning("Unsupported ATS provider '%s' for %s", provider, company.get("name"))
            continue

        try:
            if provider == "smartrecruiters":
                jobs = fetch_smartrecruiters_jobs(slug, city_hint=company.get("city"))
            else:
                jobs = fetcher(slug)
            jobs = filter_jobs_by_city(jobs, company.get("city"))
        except Exception as exc:
            logger.warning("Failed fetching %s (%s/%s): %s", company["name"], provider, slug, exc)
            continue

        counts = {"Fresher": 0, "Internship": 0, "Walk-In": 0, "Experienced": 0}
        for job in jobs:
            counts[job.category] += 1

        fresher_count = counts["Fresher"] + counts["Walk-In"]
        intern_count = counts["Internship"]

        logger.info(
            "%-22s | %-15s | hyd_live=%-3d fresher=%-2d intern=%-2d walkin=%-2d exp=%-3d",
            company["name"][:22],
            provider,
            len(jobs),
            counts["Fresher"],
            intern_count,
            counts["Walk-In"],
            counts["Experienced"],
        )

        if client is not None and len(jobs) > 0:
            sync_company_to_supabase(client, company, jobs, fresher_count, intern_count)

        summary.append(
            {
                "company": company["name"],
                "provider": provider,
                "slug": slug,
                "total_jobs": len(jobs),
                "fresher_count": fresher_count,
                "intern_count": intern_count,
                "walkin_count": counts["Walk-In"],
                "experienced_count": counts["Experienced"],
            }
        )

    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest live ATS jobs into HireRadar Supabase.")
    parser.add_argument("--seed", type=Path, default=DEFAULT_SEED_PATH, help="Path to companies_seed.json")
    parser.add_argument("--dry-run", action="store_true", help="Fetch and classify without writing to Supabase")
    parser.add_argument("--limit", type=int, default=None, help="Limit number of seed companies to process")
    parser.add_argument("--city", type=str, default=None, help="Only process companies in this city (e.g. Hyderabad)")
    parser.add_argument("--replace-mock", action="store_true", help="Clear existing mock rows before live sync")
    args = parser.parse_args()
    run(
        seed_path=args.seed,
        dry_run=args.dry_run,
        limit=args.limit,
        city_filter=args.city,
        replace_mock=args.replace_mock,
    )


if __name__ == "__main__":
    main()
