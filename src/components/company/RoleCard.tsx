import { useState } from 'react';
import { AlertCircle, Check, ExternalLink, Flag, ShieldCheck } from 'lucide-react';
import type { AppliedJobRecord } from '../../lib/authService';
import { isRecentlyVerified, reportBrokenLink } from '../../lib/radarApi';
import { buildCourseraSkillUrl, computeJobMatch } from '../../lib/resumeMatcher';
import type { FresherRole } from '../../types/company';
import { formatSourceBadge } from '../monetization/PipelineAuditModal';

export function isAdzunaUrl(url?: string): boolean {
  return Boolean(url && /adzuna\./i.test(url));
}

export function isDirectApplyLink(item: { applyUrl?: string; sourceTier?: string }): boolean {
  if (isAdzunaUrl(item.applyUrl)) return false;
  return item.sourceTier === 'ATS_DIRECT' || item.sourceTier === 'WORKDAY_PORTAL' || !item.sourceTier;
}

export function getApplySortRank(item: { applyUrl?: string; sourceTier?: string }): number {
  if (isAdzunaUrl(item.applyUrl)) return 2;
  if (item.sourceTier === 'ATS_DIRECT' || item.sourceTier === 'WORKDAY_PORTAL') return 0;
  return 1;
}

interface RoleCardProps {
  role: FresherRole;
  companyId: string;
  variant: 'fresher' | 'experienced';
  isApplied: boolean;
  userSkills?: string[];
  onTrackApplied?: (job: AppliedJobRecord) => void;
}

export function RoleCard({
  role,
  companyId,
  variant,
  isApplied,
  userSkills = [],
  onTrackApplied,
}: RoleCardProps) {
  const [reported, setReported] = useState(false);
  const [isReporting, setIsReporting] = useState(false);

  const isAdzuna = isAdzunaUrl(role.applyUrl);
  const isDirect = isDirectApplyLink(role);
  const liveVerified = isRecentlyVerified(role.checkStatus, role.lastCheckedAt);
  const isUncheckable = role.checkStatus === 'uncheckable';
  const match = computeJobMatch(userSkills, role);
  const matchedSet = new Set((match?.matchedSkills ?? []).map((s) => s.toLowerCase()));

  const handleReportBroken = async () => {
    if (reported || isReporting) return;
    setIsReporting(true);
    try {
      await reportBrokenLink({
        jobId: role.id,
        companyId,
        jobTitle: role.title,
        applyUrl: role.applyUrl,
        reason: 'broken_or_closed_link',
      });
      setReported(true);
    } finally {
      setIsReporting(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs transition-colors hover:border-slate-300">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900 leading-snug">{role.title}</h3>
        <div className="flex items-center gap-1.5 shrink-0">
          {match && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono-data text-[10px] font-bold ${
                match.tier === 'strong'
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : match.tier === 'good'
                    ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                    : 'bg-slate-100 text-slate-600 ring-1 ring-slate-200'
              }`}
              title={`Matched ${match.matchedSkills.length} skill(s) from your resume`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  match.tier === 'strong'
                    ? 'bg-emerald-500'
                    : match.tier === 'good'
                      ? 'bg-blue-500'
                      : 'bg-slate-400'
                }`}
              />
              {match.score}%
            </span>
          )}
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
            {role.mode}
          </span>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
        <span
          className={`font-mono-data font-semibold ${
            variant === 'fresher' ? 'text-emerald-700' : 'text-blue-700'
          }`}
        >
          {role.ctcLpa}
        </span>
        <span className="text-slate-400">•</span>
        <span className="text-slate-600 font-medium">
          {variant === 'fresher' ? `Batch ${role.batch}` : role.batch}
        </span>
        {variant === 'fresher' && (
          <>
            <span className="text-slate-400">•</span>
            <span className="font-mono-data text-slate-500">{role.openings} openings</span>
          </>
        )}
      </div>

      {role.skills.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {role.skills.map((skill) => {
            const isMatched = matchedSet.has(skill.toLowerCase());
            const isMissing = Boolean(
              match && match.missingSkills.some((ms) => ms.toLowerCase() === skill.toLowerCase())
            );
            return (
              <span
                key={skill}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                  isMatched
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                    : isMissing
                      ? 'border border-dashed border-slate-300 bg-slate-50/70 text-slate-500'
                      : 'bg-slate-100/90 text-slate-700'
                }`}
                title={
                  isMatched
                    ? 'Matched on your resume'
                    : isMissing
                      ? 'Missing from your resume'
                      : undefined
                }
              >
                {isMatched && <Check className="h-2.5 w-2.5 text-emerald-600" />}
                {isMissing && <span className="text-[10px] text-slate-400">+</span>}
                {skill}
              </span>
            );
          })}
        </div>
      )}

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
              isAdzuna
                ? 'bg-amber-50 text-amber-800 border border-amber-200/70'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            {isAdzuna ? 'Aggregator (Adzuna)' : formatSourceBadge(role.sourceList, role.sourceTier)}
          </span>
          {liveVerified && (
            <span
              className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200/70"
              title={`Link verified ${role.lastCheckedAt ? new Date(role.lastCheckedAt).toLocaleDateString() : 'recently'}`}
            >
              <ShieldCheck className="h-3 w-3" />
              Live Verified
            </span>
          )}
          {isUncheckable && (
            <span
              className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500"
              title="Employer portal blocks automated link checks; verify on the apply page"
            >
              <AlertCircle className="h-3 w-3" />
              Check unavailable
            </span>
          )}
        </div>
        {match && match.missingSkills.length > 0 && (
          <a
            href={buildCourseraSkillUrl(match.missingSkills)}
            target="_blank"
            rel="sponsored noopener noreferrer"
            title={`Affiliate link: Coursera courses for ${match.missingSkills.join(', ')} (HireRadar may earn a commission at no extra cost)`}
            className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 hover:text-blue-700 transition-colors"
          >
            <span>Upskill on Coursera</span>
            <span className="rounded bg-slate-100 px-1 py-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-500">
              Affiliate
            </span>
            <ExternalLink className="h-2.5 w-2.5" />
          </a>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] text-slate-400 truncate">Posted {role.postedAgo}</span>
          <button
            type="button"
            disabled={reported || isReporting}
            onClick={() => void handleReportBroken()}
            title="Flag this listing if the link is broken or closed"
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors cursor-pointer disabled:cursor-default ${
              reported
                ? 'bg-amber-50 text-amber-800'
                : 'text-slate-400 hover:bg-slate-100 hover:text-rose-600'
            }`}
          >
            <Flag className="h-2.5 w-2.5" />
            <span>{reported ? 'Reported' : 'Report broken link'}</span>
          </button>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {onTrackApplied && (
            <button
              type="button"
              onClick={() =>
                onTrackApplied({
                  jobId: role.id,
                  companyId,
                  jobTitle: role.title,
                  status: isApplied ? 'saved' : 'applied',
                  applyUrl: role.applyUrl,
                })
              }
              className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                isApplied
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {isApplied ? 'Applied ✓' : 'Track'}
            </button>
          )}
          <a
            href={role.applyUrl}
            target="_blank"
            rel="noreferrer"
            title={
              isAdzuna
                ? 'Opens Adzuna job page before forwarding to the employer form'
                : 'Opens official company application portal directly'
            }
            className={`inline-flex items-center gap-1 text-xs font-semibold ${
              isAdzuna ? 'text-slate-600 hover:text-slate-900' : 'text-blue-700 hover:text-blue-800'
            }`}
          >
            {isAdzuna ? 'Via Adzuna' : isDirect ? 'Direct Apply' : 'Apply'}
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  );
}
