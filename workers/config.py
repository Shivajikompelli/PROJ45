"""Shared configuration, logging, and Supabase client utilities for HireRadar workers."""

from __future__ import annotations

import logging
import os
import re
from pathlib import Path
from typing import Any, Optional

try:
    from dotenv import load_dotenv
except ImportError:  # pragma: no cover - optional when env vars are preloaded
    def load_dotenv(*_args: Any, **_kwargs: Any) -> bool:
        return False


REPO_ROOT = Path(__file__).resolve().parent.parent
WORKERS_DIR = Path(__file__).resolve().parent
DEFAULT_SEED_PATH = WORKERS_DIR / "companies_seed.json"

# Load .env.local and .env from repo root if present (without overwriting shell env)
load_dotenv(REPO_ROOT / ".env.local", override=False)
load_dotenv(REPO_ROOT / ".env", override=False)


def configure_logging(level: str = "INFO") -> logging.Logger:
    logging.basicConfig(
        level=getattr(logging, level.upper(), logging.INFO),
        format="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
        datefmt="%H:%M:%S",
    )
    return logging.getLogger("hire_radar.workers")


def get_supabase_credentials() -> tuple[Optional[str], Optional[str]]:
    url = os.getenv("SUPABASE_URL") or os.getenv("VITE_SUPABASE_URL")
    key = (
        os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        or os.getenv("SUPABASE_KEY")
        or os.getenv("VITE_SUPABASE_ANON_KEY")
    )
    return url, key


def get_supabase_client() -> Any:
    """Create a Supabase client if credentials and the `supabase` package are available."""
    url, key = get_supabase_credentials()
    if not url or not key:
        return None
    try:
        from supabase import create_client
    except ImportError as exc:
        raise RuntimeError(
            "The 'supabase' Python package is not installed. "
            "Run: pip install -r workers/requirements.txt"
        ) from exc
    return create_client(url, key)


def get_llm_config() -> dict[str, str]:
    """Dual-provider LLM configuration: Gemini API (primary) + NVIDIA NIM (fast fallback)."""
    return {
        "gemini_api_key": os.getenv("GEMINI_API_KEY", "").strip(),
        "gemini_model": os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash",
        "nvidia_api_key": os.getenv("NVIDIA_API_KEY", "").strip(),
        "nvidia_base_url": os.getenv("NVIDIA_BASE_URL", "https://integrate.api.nvidia.com/v1").rstrip("/"),
        "nvidia_model": os.getenv("NVIDIA_MODEL", "meta/llama-3.3-70b-instruct").strip() or "meta/llama-3.3-70b-instruct",
    }


def slugify(value: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return cleaned[:64] or "item"


def make_short_code(name: str) -> str:
    words = [w for w in re.split(r"[^A-Za-z0-9]+", name) if w]
    if len(words) >= 2:
        return (words[0][0] + words[1][0]).upper()
    if words:
        return words[0][:2].upper()
    return "CO"


def to_ewkt_point(lng: float, lat: float) -> str:
    return f"SRID=4326;POINT({lng} {lat})"
