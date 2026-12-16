"""Shared data contracts, source tiers, and base interface for Layer 1 API handlers.

Handlers live in Layer 1 (`workers/handlers/`): they ONLY fetch and normalize
external API responses into `RawJobRecord` objects. They contain ZERO database,
Supabase, or application-state logic.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Literal, Optional

SourceTier = Literal[
    "ATS_DIRECT",
    "WORKDAY_PORTAL",
    "AGGREGATOR_API",
    "LINKEDIN_GUEST",
]

# Higher number = higher trust when selecting the canonical apply_url on merge
SOURCE_TIER_PRIORITY: dict[str, int] = {
    "ATS_DIRECT": 4,
    "WORKDAY_PORTAL": 3,
    "AGGREGATOR_API": 2,
    "LINKEDIN_GUEST": 1,
}


@dataclass
class RawJobRecord:
    """Standardized job payload emitted by every API handler."""

    source: str  # e.g. 'greenhouse', 'lever', 'ashby', 'workday', 'adzuna', 'jooble', 'linkedin_guest'
    external_id: str
    company_name: str
    title: str
    location: str
    city: str
    apply_url: str
    source_tier: SourceTier = "ATS_DIRECT"
    description: str = ""
    work_mode: Optional[str] = None  # 'Onsite' | 'Hybrid' | 'Remote'
    compensation: Optional[str] = None  # e.g. '12 – 18 LPA'
    posted_at: str = "Live"
    application_deadline: Optional[str] = None
    company_website: Optional[str] = None
    company_industry: Optional[str] = None
    company_sector_hint: Optional[str] = None  # 'IT' | 'Non-IT'
    lat: Optional[float] = None
    lng: Optional[float] = None
    hub_hint: Optional[str] = None
    address_hint: Optional[str] = None
    skills_hint: list[str] = field(default_factory=list)


class BaseJobHandler(ABC):
    """Abstract interface implemented by every aggregator and ATS handler."""

    name: str = "base"
    source_tier: SourceTier = "ATS_DIRECT"
    last_status: str = "OK"  # OK | Auth Missing | Rate Limited | Error

    def is_configured(self) -> bool:
        """Return True if required credentials/config for this handler are present."""
        return True

    @abstractmethod
    def fetch(
        self,
        city: str = "Hyderabad",
        queries: Optional[list[str]] = None,
        max_pages: int = 2,
    ) -> list[RawJobRecord]:
        """Fetch raw live job listings for the given city."""
        raise NotImplementedError
