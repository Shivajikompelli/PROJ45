"""Shared data contracts and base interface for all HireRadar job API handlers.

Handlers live in Layer 1 (`workers/handlers/`): they ONLY fetch and normalize
external API responses into `RawJobRecord` objects. They contain ZERO database,
Supabase, or application-state logic.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Optional


@dataclass
class RawJobRecord:
    """Standardized job payload emitted by every API handler."""

    source: str  # e.g. 'adzuna', 'jsearch', 'workday', 'greenhouse', 'lever', 'ashby', 'smartrecruiters'
    external_id: str
    company_name: str
    title: str
    location: str
    city: str
    apply_url: str
    description: str = ""
    work_mode: Optional[str] = None  # 'Onsite' | 'Hybrid' | 'Remote'
    compensation: Optional[str] = None  # e.g. '12 – 18 LPA'
    posted_at: str = "Live"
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
