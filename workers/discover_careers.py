"""Automated Website -> Careers Portal & ATS Discovery Worker (Layer 2).

Reads permanent directory companies (from `supabase/global_directory_sync.sql` or a
provided list), probes each company's official website and public ATS endpoints
(Greenhouse, Lever, Ashby, Workday, SmartRecruiters), and exports verified
`careers_url`, `ats_provider`, and `ats_slug` updates to SQL.

Usage:
  python3 -m workers.discover_careers --limit 40 --export-sql supabase/careers_discovery_updates.sql
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import re
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path

USER_AGENT = "HireRadar-CareersDiscovery/1.0 (+https://github.com/Shivajikompelli/PROJ45)"

ATS_HOST_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("greenhouse", re.compile(r"boards\.greenhouse\.io/([a-z0-9_-]+)", re.I)),
    ("lever", re.compile(r"jobs\.lever\.co/([a-z0-9_-]+)", re.I)),
    ("ashby", re.compile(r"jobs\.ashbyhq\.com/([a-z0-9_-]+)", re.I)),
    ("workday", re.compile(r"([a-z0-9-]+)\.wd\d+\.myworkdayjobs\.com", re.I)),
    ("smartrecruiters", re.compile(r"jobs\.smartrecruiters\.com/([a-z0-9_-]+)", re.I)),
]


@dataclass
class DiscoveryResult:
    company_id: str
    name: str
    website_url: str
    careers_url: str
    ats_provider: str | None
    ats_slug: str | None
    live_jobs_detected: int


def _extract_domain_root(website_url: str) -> str:
    try:
        host = urllib.parse.urlparse(website_url).netloc.lower()
        host = re.sub(r"^www\.", "", host)
        parts = host.split(".")
        if len(parts) >= 2:
            # Handle co.in / com.au etc.
            if parts[-2] in ("co", "com", "org", "net") and len(parts) >= 3:
                return parts[-3]
            return parts[-2]
    except Exception:
        pass
    return ""


def _probe_json_ats(slug: str) -> tuple[str | None, str | None, str | None, int]:
    """Check public Greenhouse, Lever, and Ashby JSON endpoints for `slug`."""
    if not slug or len(slug) < 2:
        return None, None, None, 0

    checks = [
        ("greenhouse", f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs", f"https://boards.greenhouse.io/{slug}"),
        ("lever", f"https://api.lever.co/v0/postings/{slug}?mode=json", f"https://jobs.lever.co/{slug}"),
        ("ashby", f"https://api.ashbyhq.com/posting-api/job-board/{slug}", f"https://jobs.ashbyhq.com/{slug}"),
    ]
    for provider, api_url, board_url in checks:
        try:
            req = urllib.request.Request(api_url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=6) as resp:
                if resp.status != 200:
                    continue
                payload = json.loads(resp.read().decode("utf-8", "ignore"))
                if provider == "greenhouse":
                    jobs = payload.get("jobs", []) if isinstance(payload, dict) else []
                elif provider == "lever":
                    jobs = payload if isinstance(payload, list) else []
                else:
                    jobs = payload.get("jobs", []) if isinstance(payload, dict) else []
                if len(jobs) > 0:
                    return provider, slug, board_url, len(jobs)
        except Exception:
            continue
    return None, None, None, 0


def _probe_careers_paths(website_url: str) -> tuple[str | None, str | None, str | None]:
    """Probe /careers, /jobs, and careers.<domain> for a live 200 page & ATS redirects."""
    parsed = urllib.parse.urlparse(website_url)
    if not parsed.scheme or not parsed.netloc:
        return None, None, None
    origin = f"{parsed.scheme}://{parsed.netloc}"
    bare_host = re.sub(r"^www\.", "", parsed.netloc)
    candidates = [
        f"{origin}/careers",
        f"{origin}/jobs",
        f"https://careers.{bare_host}",
    ]
    for url in candidates:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT}, method="HEAD")
            with urllib.request.urlopen(req, timeout=6) as resp:
                final_url = resp.geturl()
                if 200 <= resp.status < 400:
                    for provider, pattern in ATS_HOST_PATTERNS:
                        m = pattern.search(final_url)
                        if m:
                            return final_url, provider, m.group(1)
                    return final_url, None, None
        except urllib.error.HTTPError as err:
            if err.code == 405:
                # Server disallows HEAD — treat as reachable careers endpoint
                return url, None, None
            continue
        except Exception:
            continue
    return None, None, None


def discover_for_company(item: tuple[str, str, str, str]) -> DiscoveryResult:
    company_id, name, website_url, existing_careers = item
    slug = _extract_domain_root(website_url)

    # 1. Check direct public ATS JSON boards first (highest-value signal)
    ats_provider, ats_slug, board_url, live_jobs = _probe_json_ats(slug)
    if ats_provider and board_url:
        return DiscoveryResult(
            company_id=company_id,
            name=name,
            website_url=website_url,
            careers_url=board_url,
            ats_provider=ats_provider,
            ats_slug=ats_slug,
            live_jobs_detected=live_jobs,
        )

    # 2. Probe standard careers paths on official domain
    verified_url, redirect_ats, redirect_slug = _probe_careers_paths(website_url)
    return DiscoveryResult(
        company_id=company_id,
        name=name,
        website_url=website_url,
        careers_url=verified_url or existing_careers,
        ats_provider=redirect_ats,
        ats_slug=redirect_slug,
        live_jobs_detected=0,
    )


def parse_directory_sql(sql_path: Path) -> list[tuple[str, str, str, str]]:
    """Extract (id, name, website_url, careers_url) tuples from global_directory_sync.sql."""
    text = sql_path.read_text(encoding="utf-8")
    pattern = re.compile(
        r"values \('([^']+)', '((?:[^']|'')*)', '[^']*', '[^']*'::public\.company_sector, .*?"
        r"'Stable', '([^']*)', '([^']*)'"
    )
    items: list[tuple[str, str, str, str]] = []
    for m in pattern.finditer(text):
        cid = m.group(1)
        name = m.group(2).replace("''", "'")
        website = m.group(3)
        careers = m.group(4)
        if website:
            items.append((cid, name, website, careers))
    return items


def _esc(val: str) -> str:
    return "'" + val.replace("'", "''") + "'"


def export_updates_sql(results: list[DiscoveryResult], output_path: Path) -> int:
    lines = [
        "-- ============================================================================",
        "-- HireRadar — Automated Careers URL & ATS Discovery Updates",
        f"-- Verified Companies: {len(results)}",
        "-- ============================================================================",
        "",
        "begin;",
        "",
    ]
    count = 0
    for r in results:
        if not r.careers_url and not r.ats_provider:
            continue
        set_parts = [f"careers_url = {_esc(r.careers_url)}", "updated_at = now()"]
        if r.ats_provider:
            set_parts.append(f"ats_provider = {_esc(r.ats_provider)}")
        if r.ats_slug:
            set_parts.append(f"ats_slug = {_esc(r.ats_slug)}")
        lines.append(f"update public.companies set {', '.join(set_parts)} where id = {_esc(r.company_id)};")
        count += 1

    lines.extend(["", "commit;", ""])
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text("\n".join(lines), encoding="utf-8")
    return count


def main() -> None:
    parser = argparse.ArgumentParser(description="Discover verified careers URLs and ATS boards from company websites.")
    parser.add_argument("--input-sql", default="supabase/global_directory_sync.sql", help="Input directory SQL")
    parser.add_argument("--limit", type=int, default=40, help="Number of companies to probe")
    parser.add_argument("--workers", type=int, default=12, help="Concurrent probe threads")
    parser.add_argument("--export-sql", default="supabase/careers_discovery_updates.sql", help="Output SQL path")
    args = parser.parse_args()

    items = parse_directory_sql(Path(args.input_sql))[: args.limit]
    results: list[DiscoveryResult] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        for res in pool.map(discover_for_company, items):
            results.append(res)

    ats_found = [r for r in results if r.ats_provider]
    verified_careers = [r for r in results if r.careers_url]
    export_updates_sql(results, Path(args.export_sql))

    print("\nHireRadar Careers & ATS Discovery Report")
    print("=" * 94)
    print(f"{'Company':<26} | {'ATS':<12} | {'Live Jobs':>9} | {'Verified Careers URL'}")
    print("-" * 94)
    for r in sorted(results, key=lambda x: (-x.live_jobs_detected, x.name))[:20]:
        print(f"{r.name[:26]:<26} | {(r.ats_provider or '-'):<12} | {r.live_jobs_detected:>9} | {r.careers_url[:42]}")
    print("-" * 94)
    print(
        f"Probed: {len(results)} | Verified Careers URLs: {len(verified_careers)} | "
        f"ATS Auto-Detected: {len(ats_found)} | Live Jobs Found: {sum(r.live_jobs_detected for r in results)}"
    )
    print("=" * 94)


if __name__ == "__main__":
    main()
