"""Layer 1 — Pluggable Job Source API Handlers (fetch-only, zero DB logic)."""

from workers.handlers.adzuna import AdzunaHandler
from workers.handlers.amazon_jobs import AmazonJobsHandler
from workers.handlers.ats_boards import AtsBoardsHandler
from workers.handlers.base import (
    SOURCE_TIER_PRIORITY,
    BaseJobHandler,
    RawJobRecord,
    SourceTier,
)
from workers.handlers.eightfold import EightfoldHandler
from workers.handlers.jooble import JoobleHandler
from workers.handlers.jsearch import JSearchHandler
from workers.handlers.linkedin_guest import LinkedInGuestHandler
from workers.handlers.oracle_hcm import OracleHcmHandler
from workers.handlers.remote_boards import RemoteBoardsHandler
from workers.handlers.workday import WorkdayHandler

HANDLER_REGISTRY: dict[str, type[BaseJobHandler]] = {
    "adzuna": AdzunaHandler,
    "amazon": AmazonJobsHandler,
    "ats": AtsBoardsHandler,
    "eightfold": EightfoldHandler,
    "jooble": JoobleHandler,
    "jsearch": JSearchHandler,
    "linkedin_guest": LinkedInGuestHandler,
    "oracle_hcm": OracleHcmHandler,
    "remote_boards": RemoteBoardsHandler,
    "workday": WorkdayHandler,
}

__all__ = [
    "AdzunaHandler",
    "AmazonJobsHandler",
    "AtsBoardsHandler",
    "BaseJobHandler",
    "EightfoldHandler",
    "HANDLER_REGISTRY",
    "JoobleHandler",
    "JSearchHandler",
    "LinkedInGuestHandler",
    "OracleHcmHandler",
    "RawJobRecord",
    "RemoteBoardsHandler",
    "SOURCE_TIER_PRIORITY",
    "SourceTier",
    "WorkdayHandler",
]
