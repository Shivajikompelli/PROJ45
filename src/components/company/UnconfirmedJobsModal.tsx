import { useEffect, useState } from 'react';
import { ExternalLink, Flag, Loader2, MapPinOff } from 'lucide-react';
import {
  fetchUnconfirmedLocationJobs,
  reportBrokenLink,
  type UnconfirmedJobRow,
} from '../../lib/radarApi';
import { ModalShell } from '../ui/ModalShell';

interface UnconfirmedJobsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function UnconfirmedJobsModal({ isOpen, onClose }: UnconfirmedJobsModalProps) {
  const [jobs, setJobs] = useState<UnconfirmedJobRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [reportedIds, setReportedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setLoading(true);
    void fetchUnconfirmedLocationJobs(60)
      .then((rows) => {
        if (!cancelled) setJobs(rows);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const handleReport = async (job: UnconfirmedJobRow) => {
    if (reportedIds.has(job.id)) return;
    await reportBrokenLink({
      jobId: job.id,
      companyId: job.companyId,
      jobTitle: job.title,
      applyUrl: job.applyUrl,
      reason: 'broken_or_closed_link',
    });
    setReportedIds((prev) => new Set(prev).add(job.id));
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Location Unconfirmed"
      subtitle="Jobs with unclear, remote-wide, or unverified city locations (kept off city map pins)"
      icon={<MapPinOff className="h-4 w-4" />}
      iconBgClass="bg-amber-600 text-white"
      maxWidthClass="max-w-xl"
    >
      <div className="drawer-scroll flex-1 overflow-y-auto p-5 space-y-3">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 text-slate-500 gap-2">
            <Loader2 className="h-5 w-5 animate-spin text-slate-700" />
            <span className="text-xs font-medium">Loading unconfirmed-location listings...</span>
          </div>
        ) : jobs.length === 0 ? (
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-6 text-center space-y-1.5">
            <p className="text-sm font-semibold text-slate-800">All active listings have confirmed locations</p>
            <p className="text-xs text-slate-500">
              Any job whose posting does not clearly specify a city is listed here instead of being pinned on the map.
            </p>
          </div>
        ) : (
          jobs.map((job) => {
            const isReported = reportedIds.has(job.id);
            return (
              <div
                key={job.id}
                className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-slate-900 truncate">{job.title}</h4>
                    <p className="mt-0.5 text-xs text-slate-500 truncate">
                      <span className="font-semibold text-slate-700">{job.companyName}</span>
                      {' · '}
                      <span>{job.rawLocation}</span>
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    {job.workMode}
                  </span>
                </div>

                {job.skills.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {job.skills.map((s) => (
                      <span
                        key={s}
                        className="rounded-md bg-slate-100/90 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-400">Posted {job.postedAgo}</span>
                    <button
                      type="button"
                      disabled={isReported}
                      onClick={() => void handleReport(job)}
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium cursor-pointer disabled:cursor-default ${
                        isReported
                          ? 'bg-amber-50 text-amber-800'
                          : 'text-slate-400 hover:bg-slate-100 hover:text-rose-600'
                      }`}
                    >
                      <Flag className="h-2.5 w-2.5" />
                      <span>{isReported ? 'Reported' : 'Report broken link'}</span>
                    </button>
                  </div>
                  {job.applyUrl && (
                    <a
                      href={job.applyUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800"
                    >
                      Apply
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </ModalShell>
  );
}
