import { CheckCircle2, ExternalLink, Globe, Loader2, RefreshCw } from 'lucide-react';
import type { LiveJobCheckResult } from '../../lib/liveJobCheck';
import type { CompanyRecord } from '../../types/company';

interface LiveAtsBannerProps {
  company: CompanyRecord;
  isCheckingLive: boolean;
  liveCheck: LiveJobCheckResult | null;
  totalLiveRoles: number;
  onManualLiveCheck: () => void;
}

export function LiveAtsBanner({
  company,
  isCheckingLive,
  liveCheck,
  totalLiveRoles,
  onManualLiveCheck,
}: LiveAtsBannerProps) {
  return (
    <div className="rounded-xl border border-slate-200/90 bg-slate-50/90 p-3">
      {isCheckingLive ? (
        <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600 shrink-0" />
          <span>Checking live openings on official ATS portals...</span>
        </div>
      ) : liveCheck && liveCheck.totalFound > 0 ? (
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>
              Live ATS verified ({liveCheck.provider}) · {liveCheck.totalFound} open roles
            </span>
          </div>
          <button
            type="button"
            onClick={onManualLiveCheck}
            title="Refresh live ATS check"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
              <Globe className="h-3.5 w-3.5 text-slate-500" />
              Direct Apply &amp; Live Job Search
            </span>
            <button
              type="button"
              onClick={onManualLiveCheck}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 hover:bg-slate-200/70 cursor-pointer"
            >
              <RefreshCw className="h-2.5 w-2.5" />
              Re-check
            </button>
          </div>
          {totalLiveRoles === 0 && (
            <p className="text-[11px] text-slate-500 leading-relaxed">
              {company.name} hosts jobs on a custom portal. Check live openings directly:
            </p>
          )}
          <div className="flex flex-wrap gap-1.5">
            <a
              href={company.careersUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
            >
              Official Careers
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
            <a
              href={`https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(company.name)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
            >
              LinkedIn Jobs
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
            <a
              href={`https://www.google.com/search?q=${encodeURIComponent(`${company.name} jobs careers`)}&ibp=htl;jobs`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
            >
              Google Jobs
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
