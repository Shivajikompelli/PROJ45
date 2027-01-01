import { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Database,
  GitMerge,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { fetchPipelineAuditStats, type PipelineAuditStats } from '../../lib/radarApi';

interface PipelineAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const TIER_META: Record<
  string,
  { label: string; description: string; badgeClass: string; barClass: string }
> = {
  ATS_DIRECT: {
    label: 'ATS Direct (Tier 1)',
    description: 'Greenhouse, Lever, Ashby & Official Portals',
    badgeClass: 'bg-blue-50 text-blue-700',
    barClass: 'bg-blue-600',
  },
  WORKDAY_PORTAL: {
    label: 'Workday Portal (Tier 2)',
    description: 'Enterprise IT & Non-IT Workday CXS',
    badgeClass: 'bg-emerald-50 text-emerald-700',
    barClass: 'bg-emerald-600',
  },
  AGGREGATOR_API: {
    label: 'Aggregator API (Tier 3)',
    description: 'Adzuna India & Jooble REST Feeds',
    badgeClass: 'bg-amber-50 text-amber-800',
    barClass: 'bg-amber-500',
  },
  LINKEDIN_GUEST: {
    label: 'LinkedIn Guest (Tier 4)',
    description: 'Logged-out LinkedIn Guest Search',
    badgeClass: 'bg-sky-50 text-sky-700',
    barClass: 'bg-sky-600',
  },
};

export function formatSourceBadge(sourceList?: string[], sourceTier?: string): string {
  const list = sourceList && sourceList.length > 0 ? sourceList : sourceTier ? [sourceTier] : [];
  if (list.length === 0) return 'Career Portal';

  const friendly = list.map((tier) => {
    switch (tier) {
      case 'ATS_DIRECT':
        return 'Career Portal';
      case 'WORKDAY_PORTAL':
        return 'Workday';
      case 'AGGREGATOR_API':
        return 'Job Aggregator';
      case 'LINKEDIN_GUEST':
        return 'External Listing';
      default:
        return 'Job Feed';
    }
  });

  const unique = Array.from(new Set(friendly));
  if (unique.length === 1) {
    return unique[0] === 'Career Portal' ? 'Official Career Portal' : unique[0];
  }
  return `Listed on ${unique.join(' & ')}`;
}

export function PipelineAuditModal({ isOpen, onClose }: PipelineAuditModalProps) {
  const [stats, setStats] = useState<PipelineAuditStats | null>(null);
  const [loading, setLoading] = useState(false);

  const loadStats = async () => {
    setLoading(true);
    try {
      const data = await fetchPipelineAuditStats();
      setStats(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    loadStats();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const totalActive = stats?.totalActiveJobs ?? 0;

  return (
    <div
      id="pipeline-audit-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Data and Sync Status"
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bento-surface flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold tracking-tight text-slate-900">
                Data &amp; Sync Status
              </h2>
              <p className="text-[11px] font-medium text-slate-500">
                4-Tier Ingestion, SHA-256 Deduplication &amp; Stale-Job Reaper
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={loadStats}
              disabled={loading}
              title="Refresh live audit stats"
              className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              id="close-audit-modal-btn"
              type="button"
              onClick={onClose}
              aria-label="Close audit modal"
              className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="drawer-scroll flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* KPI Summary Row */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-slate-200/80 bg-white p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                <Activity className="h-3.5 w-3.5 text-blue-600" />
                Active Live Jobs
              </div>
              <div className="mt-1.5 font-mono-data text-xl font-bold text-slate-900">
                {loading && !stats ? '…' : totalActive}
              </div>
              <div className="mt-0.5 text-[10px] font-medium text-slate-400">
                Source: {stats?.source === 'supabase' ? 'Supabase Live' : 'Local Seed'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                <GitMerge className="h-3.5 w-3.5 text-emerald-600" />
                Duplicates Merged
              </div>
              <div className="mt-1.5 font-mono-data text-xl font-bold text-emerald-700">
                {loading && !stats ? '…' : stats?.totalDuplicatesMerged ?? 0}
              </div>
              <div className="mt-0.5 text-[10px] font-medium text-slate-400">
                Cross-posted SHA-256 hits
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                Pruned (7 Days)
              </div>
              <div className="mt-1.5 font-mono-data text-xl font-bold text-rose-700">
                {loading && !stats ? '…' : stats?.prunedLast7Days ?? 0}
              </div>
              <div className="mt-0.5 text-[10px] font-medium text-slate-400">
                Auto-closed stale roles
              </div>
            </div>
          </div>

          {/* 4-Tier Breakdown */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                Live Jobs by Source Tier
              </h3>
              <span className="text-[11px] font-medium text-slate-400">
                Priority: ATS &gt; Workday &gt; Aggregator &gt; LinkedIn
              </span>
            </div>

            <div className="mt-3 space-y-3">
              {(['ATS_DIRECT', 'WORKDAY_PORTAL', 'AGGREGATOR_API', 'LINKEDIN_GUEST'] as const).map(
                (tier) => {
                  const count = stats?.byTier[tier] ?? 0;
                  const pct = totalActive > 0 ? Math.round((count / totalActive) * 100) : 0;
                  const meta = TIER_META[tier];

                  return (
                    <div key={tier} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                          <span className="hidden sm:inline text-[11px] text-slate-400">
                            {meta.description}
                          </span>
                        </div>
                        <span className="font-mono-data font-semibold text-slate-800">
                          {count} <span className="text-slate-400 font-normal">({pct}%)</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${meta.barClass}`}
                          style={{ width: `${Math.max(pct, count > 0 ? 3 : 0)}%` }}
                        />
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          </div>

          {/* Sample Cross-Posted Merged Jobs */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-4">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                Multi-Source Verified Jobs (Merged Duplicates)
              </h3>
            </div>

            {!stats || stats.sampleMergedJobs.length === 0 ? (
              <p className="mt-2.5 text-xs text-slate-500">
                No cross-posted multi-source duplicates recorded yet in Supabase. Run{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono-data text-[11px]">
                  workers/sync_pipeline.py
                </code>{' '}
                across multiple tiers to populate multi-source verification badges.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {stats.sampleMergedJobs.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-900">{item.title}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-emerald-700 font-medium">
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        <span>{formatSourceBadge(item.sourceList, item.sourceTier)}</span>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-emerald-50 px-2 py-0.5 font-mono-data text-[10px] font-bold text-emerald-700">
                      +{item.duplicateHits} merged
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
