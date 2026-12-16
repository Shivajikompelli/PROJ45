"""Layoff & Hiring-Freeze Intelligence Worker for HireRadar.

Queries Google News RSS for `'layoffs' OR 'hiring freeze'` paired with tracked
companies, extracts structured layoff counts, dates, severity, and
`stability_status` via an OpenAI-compatible LLM endpoint (with deterministic
fallback when OPENAI_API_KEY is unset), and updates `layoff_events` and
`companies.stability_status` in Supabase.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal, Optional

from workers.config import (
    DEFAULT_SEED_PATH,
    configure_logging,
    get_llm_config,
    get_supabase_client,
    slugify,
)

USER_AGENT = "HireRadarBot/1.0 (+https://github.com/Shivajikompelli/PROJ45)"

GOOGLE_NEWS_RSS_TEMPLATE = (
    "https://news.google.com/rss/search?q={query}&hl=en-IN&gl=IN&ceid=IN:en"
)

StabilityStatus = Literal["Stable", "Watch", "Hiring Freeze", "Layoff Alert"]
Severity = Literal["Low", "Medium", "High"]

LAYOFF_COUNT_RE = re.compile(
    r"\b(\d{1,3}(?:,\d{3})+|\d{2,5})\s+(?:employees?|staff|workers?|jobs?|roles?|engineers?)\b",
    re.IGNORECASE,
)
PERCENT_RE = re.compile(r"\b(\d{1,2}(?:\.\d+)?%)\s+(?:of\s+)?(?:workforce|staff|employees?)\b", re.IGNORECASE)
FREEZE_RE = re.compile(r"\b(hiring\s+freeze|paused\s+hiring|freezes?\s+hiring)\b", re.IGNORECASE)
LAYOFF_RE = re.compile(
    r"\b(layoff|layoffs|laid\s+off|lays?\s+off|job\s+cuts?|workforce\s+reduction|fires?\s+\d+)\b",
    re.IGNORECASE,
)


@dataclass
class NewsHeadline:
    title: str
    link: str
    published: str
    source: str


@dataclass
class LayoffExtraction:
    is_relevant: bool
    signal_type: Literal["layoff", "hiring_freeze", "none"]
    severity: Severity
    estimated_impact: str
    affected_units: str
    event_date: str
    summary: str
    stability_status: StabilityStatus
    source: str


def _http_get_text(url: str, timeout: float = 18.0) -> str:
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


def _http_post_json(url: str, payload: dict[str, Any], headers: dict[str, str], timeout: float = 30.0) -> Any:
    try:
        import httpx

        with httpx.Client(timeout=timeout, headers=headers) as client:
            resp = client.post(url, json=payload)
            resp.raise_for_status()
            return resp.json()
    except ImportError:
        data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(url, data=data, headers=headers, method="POST")
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))


def build_google_news_url(company_name: str) -> str:
    raw_query = f'"{company_name}" ("layoffs" OR "hiring freeze")'
    return GOOGLE_NEWS_RSS_TEMPLATE.format(query=urllib.parse.quote_plus(raw_query))


def fetch_google_news_headlines(company_name: str, max_items: int = 5) -> list[NewsHeadline]:
    url = build_google_news_url(company_name)
    raw_xml = _http_get_text(url)
    root = ET.fromstring(raw_xml)
    headlines: list[NewsHeadline] = []

    for item in root.findall(".//item")[:max_items]:
        title = (item.findtext("title") or "").strip()
        link = (item.findtext("link") or "").strip()
        published = (item.findtext("pubDate") or "").strip()
        source_el = item.find("source")
        source = (source_el.text or "Google News").strip() if source_el is not None else "Google News"
        if title:
            headlines.append(
                NewsHeadline(title=title, link=link, published=published, source=source)
            )
    return headlines


def _heuristic_extract(company_name: str, headlines: list[NewsHeadline]) -> LayoffExtraction:
    """Deterministic fallback extractor used when OPENAI_API_KEY is not configured."""
    if not headlines:
        return LayoffExtraction(
            is_relevant=False,
            signal_type="none",
            severity="Low",
            estimated_impact="None reported",
            affected_units="N/A",
            event_date="",
            summary="No recent layoff or hiring freeze headlines found.",
            stability_status="Stable",
            source="Google News RSS",
        )

    matched = [
        h
        for h in headlines
        if company_name.split()[0].lower() in h.title.lower()
        and (LAYOFF_RE.search(h.title) or FREEZE_RE.search(h.title))
    ]
    if not matched:
        return LayoffExtraction(
            is_relevant=False,
            signal_type="none",
            severity="Low",
            estimated_impact="None reported",
            affected_units="N/A",
            event_date="",
            summary="Headlines did not confirm a layoff or hiring freeze.",
            stability_status="Stable",
            source="Google News RSS",
        )

    top = matched[0]
    is_layoff = bool(LAYOFF_RE.search(top.title))
    count_match = LAYOFF_COUNT_RE.search(top.title)
    pct_match = PERCENT_RE.search(top.title)

    impact = "Undisclosed headcount"
    severity: Severity = "Medium"
    if count_match:
        raw_num = int(count_match.group(1).replace(",", ""))
        impact = f"~{raw_num:,} roles"
        severity = "High" if raw_num >= 300 else ("Medium" if raw_num >= 50 else "Low")
    elif pct_match:
        impact = f"~{pct_match.group(1)} of workforce"
        severity = "High"

    stability_status: StabilityStatus = "Layoff Alert" if is_layoff else "Hiring Freeze"
    event_date = top.published[:16] if top.published else "Recent"

    return LayoffExtraction(
        is_relevant=True,
        signal_type="layoff" if is_layoff else "hiring_freeze",
        severity=severity,
        estimated_impact=impact,
        affected_units="Reported business units",
        event_date=event_date,
        summary=top.title,
        stability_status=stability_status,
        source=top.source,
    )


def _call_gemini_json(
    api_key: str, model: str, system_prompt: str, user_prompt: str
) -> dict[str, Any]:
    """Call Google Gemini API with native JSON output mode."""
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{urllib.parse.quote(model)}:generateContent?key={urllib.parse.quote(api_key)}"
    payload = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json",
        },
    }
    resp = _http_post_json(url, payload, {"Content-Type": "application/json"})
    text = resp["candidates"][0]["content"]["parts"][0]["text"]
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip())
    return json.loads(cleaned)


def _call_nvidia_nim_json(
    api_key: str, base_url: str, model: str, system_prompt: str, user_prompt: str
) -> dict[str, Any]:
    """Call NVIDIA NIM API (OpenAI-compatible chat completions endpoint)."""
    payload = {
        "model": model,
        "temperature": 0.1,
        "max_tokens": 512,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    resp = _http_post_json(f"{base_url}/chat/completions", payload, headers)
    text = resp["choices"][0]["message"]["content"]
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip())
    # Extract first JSON object if the model wrapped it in prose
    match = re.search(r"\{[\s\S]*\}", cleaned)
    return json.loads(match.group(0) if match else cleaned)


def extract_layoff_with_llm(
    company_name: str, headlines: list[NewsHeadline]
) -> LayoffExtraction:
    """Extract structured layoff counts/dates and stability_status via Gemini (primary) or NVIDIA NIM (fallback)."""
    if not headlines:
        return _heuristic_extract(company_name, headlines)

    llm = get_llm_config()
    if not llm["gemini_api_key"] and not llm["nvidia_api_key"]:
        return _heuristic_extract(company_name, headlines)

    headlines_text = "\n".join(
        f"- [{h.published}] ({h.source}) {h.title}" for h in headlines
    )

    system_prompt = (
        "You are a workforce intelligence analyst for HireRadar. Given recent news headlines "
        "for a company, determine whether there is a verified recent layoff or hiring freeze. "
        "Return ONLY valid JSON with keys: "
        "is_relevant (boolean), signal_type ('layoff' | 'hiring_freeze' | 'none'), "
        "severity ('Low' | 'Medium' | 'High'), estimated_impact (string, e.g. '~300 roles' or '5% workforce'), "
        "affected_units (string), event_date (string, e.g. 'Dec 2026'), summary (1-2 sentence string), "
        "stability_status ('Stable' | 'Watch' | 'Hiring Freeze' | 'Layoff Alert')."
    )

    user_prompt = f"Company: {company_name}\nRecent Google News RSS Headlines:\n{headlines_text}"

    parsed: Optional[dict[str, Any]] = None
    if llm["gemini_api_key"]:
        try:
            parsed = _call_gemini_json(
                llm["gemini_api_key"], llm["gemini_model"], system_prompt, user_prompt
            )
        except Exception:
            parsed = None

    if parsed is None and llm["nvidia_api_key"]:
        try:
            parsed = _call_nvidia_nim_json(
                llm["nvidia_api_key"],
                llm["nvidia_base_url"],
                llm["nvidia_model"],
                system_prompt,
                user_prompt,
            )
        except Exception:
            parsed = None

    if parsed is None:
        return _heuristic_extract(company_name, headlines)

    try:
        is_relevant = bool(parsed.get("is_relevant", False))
        signal_type = parsed.get("signal_type", "none")
        if signal_type not in ("layoff", "hiring_freeze", "none"):
            signal_type = "none"

        severity = parsed.get("severity", "Low")
        if severity not in ("Low", "Medium", "High"):
            severity = "Medium"

        stability = parsed.get("stability_status", "Stable")
        if stability not in ("Stable", "Watch", "Hiring Freeze", "Layoff Alert"):
            stability = "Layoff Alert" if is_relevant else "Stable"

        return LayoffExtraction(
            is_relevant=is_relevant,
            signal_type=signal_type,
            severity=severity,
            estimated_impact=str(parsed.get("estimated_impact") or "Undisclosed"),
            affected_units=str(parsed.get("affected_units") or "Multiple teams"),
            event_date=str(parsed.get("event_date") or "Recent"),
            summary=str(parsed.get("summary") or headlines[0].title),
            stability_status=stability,
            source=headlines[0].source,
        )
    except Exception:
        return _heuristic_extract(company_name, headlines)


def sync_layoff_to_supabase(
    client: Any, company_id: str, extraction: LayoffExtraction
) -> None:
    update_fields: dict[str, Any] = {
        "stability_status": extraction.stability_status,
    }
    if extraction.stability_status in ("Layoff Alert", "Hiring Freeze") and extraction.severity == "High":
        update_fields["hiring_momentum"] = "Caution"

    client.table("companies").update(update_fields).eq("id", company_id).execute()

    if extraction.is_relevant and extraction.signal_type != "none":
        digest = hashlib.sha1(
            f"{company_id}:{extraction.event_date}:{extraction.summary}".encode()
        ).hexdigest()[:10]
        event_row = {
            "id": f"lo-{slugify(company_id)[:28]}-{digest}",
            "company_id": company_id,
            "severity": extraction.severity,
            "event_date": extraction.event_date,
            "affected_units": extraction.affected_units,
            "estimated_impact": extraction.estimated_impact,
            "summary": extraction.summary,
            "source": extraction.source,
            "is_active": True,
        }
        client.table("layoff_events").upsert(event_row, on_conflict="id").execute()


def load_tracked_companies(seed_path: Path) -> list[dict[str, Any]]:
    with seed_path.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    return data if isinstance(data, list) else []


def run(
    seed_path: Path = DEFAULT_SEED_PATH,
    dry_run: bool = False,
    limit: Optional[int] = None,
) -> list[dict[str, Any]]:
    logger = configure_logging()
    companies = load_tracked_companies(seed_path)
    if limit is not None:
        companies = companies[:limit]

    client = None if dry_run else get_supabase_client()
    if not dry_run and client is None:
        logger.warning("Supabase credentials not configured; running in dry-run mode.")

    llm_cfg = get_llm_config()
    active_providers = []
    if llm_cfg["gemini_api_key"]:
        active_providers.append(f"gemini:{llm_cfg['gemini_model']}")
    if llm_cfg["nvidia_api_key"]:
        active_providers.append(f"nvidia:{llm_cfg['nvidia_model']}")
    extractor_label = " -> ".join(active_providers) if active_providers else "heuristic-fallback"
    logger.info(
        "Starting layoff scan for %d companies (extractor=%s)",
        len(companies),
        extractor_label,
    )

    results: list[dict[str, Any]] = []

    for company in companies:
        name = company["name"]
        company_id = company.get("id") or slugify(f"{name}-{company.get('city', '')}")

        try:
            headlines = fetch_google_news_headlines(name)
        except Exception as exc:
            logger.warning("Google News RSS fetch failed for %s: %s", name, exc)
            continue

        extraction = extract_layoff_with_llm(name, headlines)
        logger.info(
            "%-24s | status=%-13s | severity=%-6s | impact=%s",
            name[:24],
            extraction.stability_status,
            extraction.severity,
            extraction.estimated_impact,
        )

        if client is not None:
            sync_layoff_to_supabase(client, company_id, extraction)

        results.append(
            {
                "company_id": company_id,
                "company": name,
                "stability_status": extraction.stability_status,
                "is_relevant": extraction.is_relevant,
                "severity": extraction.severity,
                "estimated_impact": extraction.estimated_impact,
                "event_date": extraction.event_date,
                "summary": extraction.summary,
            }
        )

    return results


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Scan Google News RSS for layoffs/hiring freezes and update Supabase stability_status."
    )
    parser.add_argument("--seed", type=Path, default=DEFAULT_SEED_PATH, help="Path to companies_seed.json")
    parser.add_argument("--dry-run", action="store_true", help="Extract signals without writing to Supabase")
    parser.add_argument("--limit", type=int, default=None, help="Limit number of companies to scan")
    args = parser.parse_args()
    run(seed_path=args.seed, dry_run=args.dry_run, limit=args.limit)


if __name__ == "__main__":
    main()
