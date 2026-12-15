"""Layer 1 — Pluggable Job Source API Handlers (fetch-only, zero DB logic)."""

from workers.handlers.adzuna import AdzunaHandler
from workers.handlers.ats_boards import AtsBoardsHandler
from workers.handlers.base import BaseJobHandler, RawJobRecord
from workers.handlers.jsearch import JSearchHandler
from workers.handlers.workday import WorkdayHandler

HANDLER_REGISTRY: dict[str, type[BaseJobHandler]] = {
    "adzuna": AdzunaHandler,
    "jsearch": JSearchHandler,
    "workday": WorkdayHandler,
    "ats": AtsBoardsHandler,
}

__all__ = [
    "AdzunaHandler",
    "AtsBoardsHandler",
    "BaseJobHandler",
    "HANDLER_REGISTRY",
    "JSearchHandler",
    "RawJobRecord",
    "WorkdayHandler",
]
