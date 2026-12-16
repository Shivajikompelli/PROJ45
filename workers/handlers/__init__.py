"""Layer 1 — Pluggable Job Source API Handlers (fetch-only, zero DB logic)."""

from workers.handlers.adzuna import AdzunaHandler
from workers.handlers.amazon_jobs import AmazonJobsHandler
from workers.handlers.ats_boards import AtsBoardsHandler
from workers.handlers.base import BaseJobHandler, RawJobRecord
from workers.handlers.eightfold import EightfoldHandler
from workers.handlers.jsearch import JSearchHandler
from workers.handlers.oracle_hcm import OracleHcmHandler
from workers.handlers.workday import WorkdayHandler

HANDLER_REGISTRY: dict[str, type[BaseJobHandler]] = {
    "adzuna": AdzunaHandler,
    "amazon": AmazonJobsHandler,
    "ats": AtsBoardsHandler,
    "eightfold": EightfoldHandler,
    "jsearch": JSearchHandler,
    "oracle_hcm": OracleHcmHandler,
    "workday": WorkdayHandler,
}

__all__ = [
    "AdzunaHandler",
    "AmazonJobsHandler",
    "AtsBoardsHandler",
    "BaseJobHandler",
    "EightfoldHandler",
    "HANDLER_REGISTRY",
    "JSearchHandler",
    "OracleHcmHandler",
    "RawJobRecord",
    "WorkdayHandler",
]
