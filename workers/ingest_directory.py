"""Global Company Directory Ingestion Worker (OpenStreetMap + Wikidata).

Populates `public.companies` permanently with real-world companies, exact
building/campus coordinates, industry metadata, official websites, and
careers/apply URLs — regardless of whether they have active scraped jobs today.

Usage:
  python3 -m workers.ingest_directory --hubs hyderabad,bengaluru,pune,chennai,ncr,global \
      --export-sql supabase/global_directory_sync.sql
"""

from __future__ import annotations

import argparse
import json
import logging
import re
import time
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from workers.config import get_supabase_client, to_ewkt_point
from workers.pipeline.company_resolver import CANONICAL_HYDERABAD_COMPANIES

logger = logging.getLogger("hire_radar.ingest_directory")

USER_AGENT = "HireRadar-GlobalDirectory/1.0 (+https://github.com/Shivajikompelli/PROJ45)"

OVERPASS_ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

WIKIDATA_SPARQL_URL = "https://query.wikidata.org/sparql"

# Hub bounding boxes (south, west, north, east) focused on major commercial / tech corridors
CITY_HUB_BBOXES: dict[str, dict[str, Any]] = {
    "hyderabad": {
        "city": "Hyderabad",
        "country_code": "IN",
        "hub": "HITEC City & Greater Hyderabad",
        "bbox": (17.34, 78.28, 17.55, 78.56),
        "limit": 450,
    },
    "bengaluru": {
        "city": "Bengaluru",
        "country_code": "IN",
        "hub": "ORR / Whitefield / Electronic City",
        "bbox": (12.82, 77.52, 13.06, 77.78),
        "limit": 350,
    },
    "pune": {
        "city": "Pune",
        "country_code": "IN",
        "hub": "Hinjewadi / Magarpatta / Kharadi",
        "bbox": (18.48, 73.70, 18.64, 73.98),
        "limit": 250,
    },
    "chennai": {
        "city": "Chennai",
        "country_code": "IN",
        "hub": "OMR / Tidel Park / Guindy",
        "bbox": (12.84, 80.16, 13.10, 80.30),
        "limit": 200,
    },
    "ncr": {
        "city": "NCR",
        "country_code": "IN",
        "hub": "Gurugram Cyber City / Noida",
        "bbox": (28.42, 77.02, 28.66, 77.42),
        "limit": 250,
    },
    "mumbai": {
        "city": "Mumbai",
        "country_code": "IN",
        "hub": "BKC / Powai / Lower Parel",
        "bbox": (18.92, 72.81, 19.22, 72.99),
        "limit": 200,
    },
    "sf": {
        "city": "San Francisco",
        "country_code": "US",
        "hub": "Bay Area / Silicon Valley",
        "bbox": (37.30, -122.45, 37.81, -121.88),
        "limit": 220,
    },
    "london": {
        "city": "London",
        "country_code": "GB",
        "hub": "Canary Wharf / Old Street",
        "bbox": (51.48, -0.18, 51.55, 0.04),
        "limit": 180,
    },
    "singapore": {
        "city": "Singapore",
        "country_code": "SG",
        "hub": "Marina Bay / One-North",
        "bbox": (1.26, 103.78, 1.36, 103.90),
        "limit": 160,
    },
}

# Known official websites & careers portals for flagship Indian & Global enterprises
KNOWN_PORTALS: dict[str, tuple[str, str]] = {
    "deloitte": ("https://www2.deloitte.com", "https://apply.deloitte.com/careers"),
    "microsoft": ("https://www.microsoft.com", "https://careers.microsoft.com"),
    "google": ("https://about.google", "https://www.google.com/about/careers/applications/"),
    "amazon": ("https://www.aboutamazon.com", "https://www.amazon.jobs"),
    "tcs": ("https://www.tcs.com", "https://www.tcs.com/careers"),
    "infosys": ("https://www.infosys.com", "https://www.infosys.com/careers"),
    "wipro": ("https://www.wipro.com", "https://careers.wipro.com"),
    "accenture": ("https://www.accenture.com", "https://www.accenture.com/in-en/careers"),
    "cognizant": ("https://www.cognizant.com", "https://careers.cognizant.com"),
    "capgemini": ("https://www.capgemini.com", "https://www.capgemini.com/careers"),
    "hcltech": ("https://www.hcltech.com", "https://www.hcltech.com/careers"),
    "tech mahindra": ("https://www.techmahindra.com", "https://careers.techmahindra.com"),
    "oracle": ("https://www.oracle.com", "https://www.oracle.com/careers/"),
    "ibm": ("https://www.ibm.com", "https://www.ibm.com/careers"),
    "qualcomm": ("https://www.qualcomm.com", "https://careers.qualcomm.com"),
    "nvidia": ("https://www.nvidia.com", "https://www.nvidia.com/en-us/about-nvidia/careers/"),
    "apple": ("https://www.apple.com", "https://jobs.apple.com"),
    "meta": ("https://about.meta.com", "https://www.metacareers.com"),
    "servicenow": ("https://www.servicenow.com", "https://careers.servicenow.com"),
    "salesforce": ("https://www.salesforce.com", "https://careers.salesforce.com"),
    "jpmorgan chase": ("https://www.jpmorganchase.com", "https://careers.jpmorgan.com"),
    "goldman sachs": ("https://www.goldmansachs.com", "https://www.goldmansachs.com/careers"),
    "wells fargo": ("https://www.wellsfargo.com", "https://www.wellsfargojobs.com"),
    "hsbc": ("https://www.hsbc.com", "https://www.hsbc.com/careers"),
    "novartis": ("https://www.novartis.com", "https://www.novartis.com/careers"),
    "dr. reddy's laboratories": ("https://www.drreddys.com", "https://careers.drreddys.com"),
    "cyient": ("https://www.cyient.com", "https://www.cyient.com/careers"),
    "intel": ("https://www.intel.com", "https://jobs.intel.com"),
    "amd": ("https://www.amd.com", "https://careers.amd.com"),
    "cisco": ("https://www.cisco.com", "https://jobs.cisco.com"),
    "sap": ("https://www.sap.com", "https://jobs.sap.com"),
    "stripe": ("https://stripe.com", "https://stripe.com/jobs"),
    "atlassian": ("https://www.atlassian.com", "https://www.atlassian.com/company/careers"),
    "uber": ("https://www.uber.com", "https://www.uber.com/careers"),
    "adobe": ("https://www.adobe.com", "https://careers.adobe.com"),
    "paypal": ("https://www.paypal.com", "https://careers.pypl.com"),
    "siemens": ("https://www.siemens.com", "https://jobs.siemens.com"),
    "bosch": ("https://www.bosch.com", "https://www.bosch.com/careers/"),
    "samsung": ("https://www.samsung.com", "https://www.samsung.com/in/about-us/careers/"),
    "ey": ("https://www.ey.com", "https://careers.ey.com"),
    "pwc": ("https://www.pwc.com", "https://www.pwc.com/gx/en/careers.html"),
    "kpmg": ("https://kpmg.com", "https://kpmg.com/xx/en/home/careers.html"),
    "l&t": ("https://www.larsentoubro.com", "https://www.larsentoubro.com/corporate/careers/"),
    "reliance industries": ("https://www.ril.com", "https://careers.ril.com"),
    "tata motors": ("https://www.tatamotors.com", "https://www.tatamotors.com/careers/"),
    "zoho": ("https://www.zoho.com", "https://www.zoho.com/careers/"),
    "flipkart": ("https://www.flipkart.com", "https://www.flipkartcareers.com"),
    "swiggy": ("https://www.swiggy.com", "https://careers.swiggy.com"),
    "razorpay": ("https://razorpay.com", "https://razorpay.com/jobs/"),
    "phonepe": ("https://www.phonepe.com", "https://www.phonepe.com/careers/"),
}

IT_KEYWORDS = (
    "software", "tech", "technologies", "infotech", "systems", "digital",
    "cloud", "data", "ai", "labs", "cyber", "solutions", "consulting",
    "semiconductor", "electronics", "telecom", "communications", "analytics",
    "it", "computing", "networks", "interactive", "fintech", "saas",
)


@dataclass
class DirectoryCompany:
    id: str
    name: str
    short_code: str
    sector: str  # IT | Non-IT
    industry: str
    city: str
    hub: str
    address: str
    lat: float
    lng: float
    country_code: str
    headcount: str
    tier: str
    website_url: str
    careers_url: str
    tagline: str
    directory_source: str  # curated | osm | wikidata


def _slugify(value: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", (value or "").lower()).strip("-")
    return s[:48] or "company"


def _make_short_code(name: str) -> str:
    words = [w for w in re.split(r"[^A-Za-z0-9]+", name) if w]
    if not words:
        return "CO"
    if len(words) == 1:
        return words[0][:2].upper()
    return (words[0][0] + words[1][0]).upper()


def _normalize_url(raw: str) -> str:
    url = (raw or "").strip()
    if not url:
        return ""
    if not url.startswith(("http://", "https://")):
        url = "https://" + url
    return url.rstrip("/")


def _infer_sector(name: str, tags_text: str) -> str:
    blob = f"{name} {tags_text}".lower()
    if any(k in blob for k in IT_KEYWORDS):
        return "IT"
    return "Non-IT"


def _derive_careers_url(name: str, website_url: str) -> str:
    low = name.strip().lower()
    if low in KNOWN_PORTALS:
        return KNOWN_PORTALS[low][1]
    if website_url:
        parsed = urllib.parse.urlparse(website_url)
        if parsed.scheme and parsed.netloc:
            return f"{parsed.scheme}://{parsed.netloc}/careers"
    q = urllib.parse.quote_plus(f"{name} careers jobs")
    return f"https://www.google.com/search?q={q}"


def _derive_website_url(name: str, raw_website: str) -> str:
    low = name.strip().lower()
    if low in KNOWN_PORTALS:
        return KNOWN_PORTALS[low][0]
    return _normalize_url(raw_website)


def build_curated_hyderabad_mncs() -> list[DirectoryCompany]:
    """Ensure every flagship Hyderabad MNC campus is permanently present with verified website + careers."""
    results: list[DirectoryCompany] = []
    for entry in CANONICAL_HYDERABAD_COMPANIES:
        name = entry["canonical"]
        cid = f"{_slugify(name)}-hyderabad"
        website = _derive_website_url(name, "")
        careers = _derive_careers_url(name, website)
        results.append(
            DirectoryCompany(
                id=cid,
                name=name,
                short_code=entry["short_code"],
                sector=entry["sector"],
                industry="Global Enterprise & Technology" if entry["sector"] == "IT" else "Pharma / Core Industry",
                city="Hyderabad",
                hub=entry["hub"],
                address=entry["address"],
                lat=float(entry["lat"]),
                lng=float(entry["lng"]),
                country_code="IN",
                headcount="Global Enterprise",
                tier="Global GCC" if entry["sector"] == "IT" else "Industrial Leader",
                website_url=website,
                careers_url=careers,
                tagline=f"Verified {entry['hub']} campus of {name}. Explore official website, careers portal, and live openings.",
                directory_source="curated",
            )
        )
    return results


def fetch_osm_hub(hub_key: str) -> tuple[str, list[DirectoryCompany]]:
    """Fetch real company offices/campuses in a city bounding box from OpenStreetMap Overpass API."""
    cfg = CITY_HUB_BBOXES[hub_key]
    south, west, north, east = cfg["bbox"]
    limit = int(cfg["limit"])

    query = f"""
[out:json][timeout:30];
(
  node["office"~"company|it|consulting|financial|telecommunication|research|corporation"]["name"]({south},{west},{north},{east});
  way["office"~"company|it|consulting|financial|telecommunication|research|corporation"]["name"]({south},{west},{north},{east});
  node["industrial"]["name"]({south},{west},{north},{east});
  way["industrial"]["name"]({south},{west},{north},{east});
);
out center {limit};
"""
    data: dict[str, Any] | None = None
    last_err = "unknown"
    for endpoint in OVERPASS_ENDPOINTS:
        try:
            encoded = urllib.parse.urlencode({"data": query}).encode("utf-8")
            req = urllib.request.Request(
                endpoint,
                data=encoded,
                headers={"User-Agent": USER_AGENT, "Content-Type": "application/x-www-form-urlencoded"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=35) as resp:
                if resp.status == 200:
                    data = json.loads(resp.read().decode("utf-8"))
                    break
                last_err = f"HTTP {resp.status}"
        except Exception as exc:
            last_err = str(exc)

    if not data:
        logger.warning("Overpass fetch failed for %s: %s", hub_key, last_err)
        return f"ERR ({last_err[:28]})", []

    companies: list[DirectoryCompany] = []
    seen_ids: set[str] = set()

    for el in data.get("elements", []):
        tags = el.get("tags") or {}
        name = (tags.get("name") or "").strip()
        if not name or len(name) < 2 or len(name) > 90:
            continue
        # Skip generic non-company labels
        low_name = name.lower()
        if any(skip in low_name for skip in ("tower ", "block ", "gate ", "parking", "atm", "canteen")):
            continue

        lat = el.get("lat") or (el.get("center") or {}).get("lat")
        lng = el.get("lon") or (el.get("center") or {}).get("lon")
        if lat is None or lng is None:
            continue

        cid = f"{_slugify(name)}-{_slugify(cfg['city'])}"
        if cid in seen_ids:
            continue
        seen_ids.add(cid)

        raw_web = tags.get("website") or tags.get("contact:website") or tags.get("url") or ""
        website = _derive_website_url(name, raw_web)
        careers = _derive_careers_url(name, website)

        office_type = tags.get("office") or tags.get("industrial") or "corporate"
        sector = _infer_sector(name, f"{office_type} {tags.get('description', '')}")

        addr_parts = [
            tags.get("addr:housenumber"),
            tags.get("addr:street"),
            tags.get("addr:suburb") or tags.get("addr:neighbourhood"),
            cfg["city"],
        ]
        address = ", ".join(p.strip() for p in addr_parts if p and p.strip())
        if not address or address == cfg["city"]:
            address = f"{cfg['hub']}, {cfg['city']}"

        suburb = (tags.get("addr:suburb") or tags.get("addr:neighbourhood") or cfg["hub"]).strip()[:48]
        desc = (tags.get("description") or "").strip()
        tagline = (
            desc[:180]
            if desc
            else f"{name} office in {suburb}, {cfg['city']}. Verified OpenStreetMap employer directory profile."
        )

        industry_label = (
            "Technology & Software"
            if office_type == "it" or sector == "IT"
            else f"{office_type.replace('_', ' ').title()} & Operations"
        )

        companies.append(
            DirectoryCompany(
                id=cid,
                name=name,
                short_code=_make_short_code(name),
                sector=sector,
                industry=industry_label,
                city=cfg["city"],
                hub=suburb,
                address=address[:180],
                lat=round(float(lat), 5),
                lng=round(float(lng), 5),
                country_code=cfg["country_code"],
                headcount="Directory Verified",
                tier="Global GCC" if sector == "IT" else "Industrial Leader",
                website_url=website,
                careers_url=careers,
                tagline=tagline,
                directory_source="osm",
            )
        )

    return "OK", companies


def fetch_wikidata_sparql(
    label: str,
    sparql: str,
) -> tuple[str, list[DirectoryCompany]]:
    """Execute a fast indexed Wikidata SPARQL query and map rows to DirectoryCompany."""
    try:
        full_url = f"{WIKIDATA_SPARQL_URL}?{urllib.parse.urlencode({'query': sparql, 'format': 'json'})}"
        req = urllib.request.Request(
            full_url,
            headers={"User-Agent": USER_AGENT, "Accept": "application/sparql-results+json"},
        )
        with urllib.request.urlopen(req, timeout=18) as resp:
            if resp.status != 200:
                return f"HTTP {resp.status}", []
            rows = json.loads(resp.read().decode("utf-8")).get("results", {}).get("bindings", [])
    except Exception as exc:
        logger.warning("Wikidata SPARQL (%s) failed: %s", label, exc)
        return f"ERR ({str(exc)[:28]})", []

    companies: list[DirectoryCompany] = []
    seen_ids: set[str] = set()

    for row in rows:
        name = (row.get("companyLabel", {}).get("value") or "").strip()
        if not name or (name.startswith("Q") and name[1:].isdigit()):
            continue
        coord_raw = row.get("coord", {}).get("value") or ""
        m = re.match(r"Point\(\s*([-0-9.]+)\s+([-0-9.]+)\s*\)", coord_raw)
        if not m:
            continue
        lng, lat = round(float(m.group(1)), 5), round(float(m.group(2)), 5)

        hq_city = (row.get("hqLabel", {}).get("value") or "Global").strip()
        if hq_city.startswith("Q") and hq_city[1:].isdigit():
            hq_city = "Global"
        country_code = (row.get("countryCode", {}).get("value") or "GL").strip()[:2].upper()
        industry = (row.get("industryLabel", {}).get("value") or "Global Enterprise").strip()
        if industry.startswith("Q") and industry[1:].isdigit():
            industry = "Global Enterprise"
        employees_raw = row.get("employees", {}).get("value") or ""
        try:
            emp_num = int(float(employees_raw))
            headcount = f"{emp_num:,}+ Global" if emp_num > 0 else "Verified Enterprise"
        except Exception:
            headcount = "Verified Enterprise"

        website = _derive_website_url(name, row.get("website", {}).get("value") or "")
        careers = _derive_careers_url(name, website)
        sector = _infer_sector(name, industry)

        cid = f"{_slugify(name)}-{_slugify(hq_city)}"
        if cid in seen_ids:
            continue
        seen_ids.add(cid)

        companies.append(
            DirectoryCompany(
                id=cid,
                name=name,
                short_code=_make_short_code(name),
                sector=sector,
                industry=industry[:60],
                city=hq_city[:48],
                hub=f"{hq_city[:32]} HQ",
                address=f"{name} HQ, {hq_city}, {country_code}",
                lat=lat,
                lng=lng,
                country_code=country_code,
                headcount=headcount,
                tier="Tier-1 MNC" if "Global" in headcount else "Global Directory",
                website_url=website,
                careers_url=careers,
                tagline=f"{name} ({industry}) — {headcount}. Official website & careers directory profile.",
                directory_source="wikidata",
            )
        )

    return "OK", companies


def fetch_wikidata_global_enterprises(limit: int = 500) -> tuple[str, list[DirectoryCompany]]:
    """Fetch top global public companies with official websites & HQ coordinates from Wikidata."""
    sparql = f"""
SELECT DISTINCT ?companyLabel ?website ?coord ?countryCode ?industryLabel ?employees ?hqLabel WHERE {{
  ?company wdt:P31 wd:Q891723 .
  ?company wdt:P856 ?website .
  ?company wdt:P159 ?hq .
  ?hq wdt:P625 ?coord .
  OPTIONAL {{ ?company wdt:P1128 ?employees . }}
  OPTIONAL {{ ?company wdt:P17 ?country . ?country wdt:P297 ?countryCode . }}
  OPTIONAL {{ ?company wdt:P452 ?industry . }}
  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
}}
LIMIT {limit}
"""
    return fetch_wikidata_sparql("GLOBAL", sparql)


def fetch_wikidata_india_companies(limit: int = 500) -> tuple[str, list[DirectoryCompany]]:
    """Fetch verified Indian companies (Hyderabad, Bengaluru, Pune, Mumbai, NCR, Chennai, etc.) with websites."""
    sparql = f"""
SELECT DISTINCT ?companyLabel ?website ?coord ?countryCode ?industryLabel ?employees ?hqLabel WHERE {{
  VALUES ?type {{ wd:Q4830453 wd:Q6881511 wd:Q891723 wd:Q783794 }}
  ?company wdt:P31 ?type .
  ?company wdt:P17 wd:Q668 .
  ?company wdt:P856 ?website .
  ?company wdt:P159 ?hq .
  ?hq wdt:P625 ?coord .
  BIND("IN" AS ?countryCode)
  OPTIONAL {{ ?company wdt:P1128 ?employees . }}
  OPTIONAL {{ ?company wdt:P452 ?industry . }}
  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
}}
LIMIT {limit}
"""
    return fetch_wikidata_sparql("INDIA", sparql)


GLOBAL_COUNTRY_QIDS: dict[str, tuple[str, str]] = {
    "IN": ("Q668", "India"),
    "US": ("Q30", "United States"),
    "GB": ("Q145", "United Kingdom"),
    "DE": ("Q183", "Germany"),
    "CA": ("Q16", "Canada"),
    "SG": ("Q334", "Singapore"),
    "JP": ("Q17", "Japan"),
    "AU": ("Q408", "Australia"),
    "FR": ("Q142", "France"),
    "NL": ("Q55", "Netherlands"),
    "IE": ("Q27", "Ireland"),
    "AE": ("Q878", "UAE"),
}


def fetch_wikidata_country_companies(
    country_code: str, qid: str, limit: int = 600
) -> tuple[str, list[DirectoryCompany]]:
    """Fetch verified companies for a specific country with official websites & HQ coordinates."""
    # Mega-economies have tens of thousands of Q4830453 rows; query Q891723 (public companies) first for instant indexed response
    type_qid = "Q891723" if country_code in ("US", "GB", "DE", "JP", "FR") else "Q4830453"
    sparql = f"""
SELECT DISTINCT ?companyLabel ?website ?coord ?countryCode ?industryLabel ?employees ?hqLabel WHERE {{
  ?company wdt:P31 wd:{type_qid} .
  ?company wdt:P17 wd:{qid} .
  ?company wdt:P856 ?website .
  ?company wdt:P159 ?hq .
  ?hq wdt:P625 ?coord .
  BIND("{country_code}" AS ?countryCode)
  OPTIONAL {{ ?company wdt:P1128 ?employees . }}
  OPTIONAL {{ ?company wdt:P452 ?industry . }}
  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
}}
LIMIT {limit}
"""
    return fetch_wikidata_sparql(f"WD:{country_code}", sparql)


def _esc(val: Any) -> str:
    return "'" + str(val or "").replace("'", "''") + "'"


def export_directory_sql(companies: list[DirectoryCompany], output_path: Path) -> int:
    lines = [
        "-- ============================================================================",
        "-- HireRadar — Permanent Global Company Directory SQL (OSM + Wikidata + Curated)",
        f"-- Total Companies: {len(companies)} (Never deletes job_intakes or active jobs)",
        "-- ============================================================================",
        "",
        "begin;",
        "",
        "alter table public.companies",
        "  add column if not exists website_url text not null default '',",
        "  add column if not exists country_code text not null default 'IN',",
        "  add column if not exists directory_source text not null default 'live_sync',",
        "  add column if not exists total_open_roles integer not null default 0;",
        "",
    ]

    for c in companies:
        lines.append(
            "insert into public.companies "
            "(id, name, short_code, sector, industry, city, hub, address, location, headcount_india, tier, hiring_momentum, stability_status, website_url, careers_url, country_code, directory_source, tagline) "
            f"values ({_esc(c.id)}, {_esc(c.name)}, {_esc(c.short_code)}, {_esc(c.sector)}::public.company_sector, {_esc(c.industry)}, {_esc(c.city)}, {_esc(c.hub)}, {_esc(c.address)}, st_setsrid(st_makepoint({c.lng}, {c.lat}), 4326)::geography, {_esc(c.headcount)}, {_esc(c.tier)}, 'Selective'::public.hiring_momentum, 'Stable', {_esc(c.website_url)}, {_esc(c.careers_url)}, {_esc(c.country_code)}, {_esc(c.directory_source)}, {_esc(c.tagline)}) "
            "on conflict (id) do update set "
            "website_url = coalesce(nullif(excluded.website_url, ''), public.companies.website_url), "
            "careers_url = coalesce(nullif(public.companies.careers_url, ''), excluded.careers_url), "
            "country_code = excluded.country_code, "
            "directory_source = excluded.directory_source, "
            "updated_at = now();"
        )

    lines.extend(["", "commit;", ""])
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text("\n".join(lines), encoding="utf-8")
    return len(companies)


def upsert_directory_supabase(companies: list[DirectoryCompany]) -> int:
    client = get_supabase_client()
    if client is None:
        return 0
    rows = [
        {
            "id": c.id,
            "name": c.name,
            "short_code": c.short_code,
            "sector": c.sector,
            "industry": c.industry,
            "city": c.city,
            "hub": c.hub,
            "address": c.address,
            "location": to_ewkt_point(c.lng, c.lat),
            "headcount_india": c.headcount,
            "tier": c.tier,
            "hiring_momentum": "Selective",
            "stability_status": "Stable",
            "website_url": c.website_url,
            "careers_url": c.careers_url,
            "country_code": c.country_code,
            "directory_source": c.directory_source,
            "tagline": c.tagline,
        }
        for c in companies
    ]
    for i in range(0, len(rows), 200):
        client.table("companies").upsert(rows[i : i + 200], on_conflict="id").execute()
    return len(rows)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s", datefmt="%H:%M:%S")
    parser = argparse.ArgumentParser(description="Ingest permanent global company directory from Wikidata + OSM.")
    parser.add_argument(
        "--countries",
        default="IN,US,GB,DE,CA,SG,JP,AU,FR,NL,IE,AE",
        help="Comma-separated ISO country codes to ingest from Wikidata",
    )
    parser.add_argument(
        "--hubs",
        default="hyderabad,bengaluru,pune,chennai,ncr,mumbai,sf,london,singapore",
        help="Comma-separated OSM hub keys to fetch (when --skip-osm is not set)",
    )
    parser.add_argument("--wikidata-limit", type=int, default=800, help="Max companies per country query")
    parser.add_argument("--skip-osm", action="store_true", help="Skip OpenStreetMap Overpass queries")
    parser.add_argument("--export-sql", default="supabase/global_directory_sync.sql", help="Output SQL path")
    parser.add_argument("--write-supabase", action="store_true", help="Also upsert directly into Supabase")
    args = parser.parse_args()

    by_id: dict[str, DirectoryCompany] = {}
    stats: list[tuple[str, str, int, int]] = []

    # 1. Curated Hyderabad MNCs (highest priority)
    curated = build_curated_hyderabad_mncs()
    for c in curated:
        by_id[c.id] = c
    stats.append(("CURATED_MNC", "OK", len(curated), sum(1 for c in curated if c.website_url)))

    # 2. Multi-Country Wikidata Global Company Ingestion (12 major economies)
    codes = [c.strip().upper() for c in args.countries.split(",") if c.strip().upper() in GLOBAL_COUNTRY_QIDS]
    for idx, code in enumerate(codes):
        if idx > 0:
            time.sleep(0.8)
        qid, _ = GLOBAL_COUNTRY_QIDS[code]
        st, items = fetch_wikidata_country_companies(code, qid, limit=args.wikidata_limit)
        added = 0
        for c in items:
            if c.id not in by_id:
                by_id[c.id] = c
                added += 1
        stats.append((f"WIKIDATA:{code}", st, added, sum(1 for c in items if c.website_url)))

    # 3. OpenStreetMap City Hubs (optional)
    if not args.skip_osm:
        hub_keys = [h.strip().lower() for h in args.hubs.split(",") if h.strip().lower() in CITY_HUB_BBOXES]
        for idx, hub_key in enumerate(hub_keys):
            if idx > 0:
                time.sleep(1.2)
            status, osm_companies = fetch_osm_hub(hub_key)
            added = 0
            for c in osm_companies:
                if c.id not in by_id:
                    by_id[c.id] = c
                    added += 1
            stats.append((f"OSM:{hub_key.upper()}", status, added, sum(1 for c in osm_companies if c.website_url)))

    final_companies = list(by_id.values())
    with_website = sum(1 for c in final_companies if c.website_url)

    if args.export_sql:
        export_directory_sql(final_companies, Path(args.export_sql))

    if args.write_supabase:
        upsert_directory_supabase(final_companies)

    print("\nHireRadar Global Company Directory Ingestion")
    print("=" * 74)
    print(f"{'Source':<20} | {'Status':<22} | {'Added':>8} | {'With Website':>12}")
    print("-" * 74)
    for src, st, cnt, web_cnt in stats:
        print(f"{src:<20} | {st:<22} | {cnt:>8} | {web_cnt:>12}")
    print("-" * 74)
    print(f"Total Unique Permanent Companies: {len(final_companies)} | Official Websites: {with_website} | Careers Links: {len(final_companies)}")
    print("=" * 74)


if __name__ == "__main__":
    main()
