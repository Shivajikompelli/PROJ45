import { Check, ExternalLink, ShieldCheck, Sparkles } from 'lucide-react';
import type { AppliedJobRecord } from '../../lib/authService';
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
  const isAdzuna = isAdzunaUrl(role.applyUrl);
  const isDirect = isDirectApplyLink(role);
  const match = computeJobMatch(userSkills, role);
  const matchedSet = new Set((match?.matchedSkills ?? []).map((s) => s.toLowerCase()));

  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs transition-colors hover:border-slate-300">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900 leading-snug">{role.title}</h3>
        <div className="flex items-center gap-1.5 shrink-0">
          {match && (
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono-data text-[10px] font-extrabold ${
                match.tier === 'strong'
                  ? 'bg-emerald-600 text-white'
                  : match.tier === 'good'
                    ? 'bg-blue-600 text-white'
                    : 'bg-amber-100 text-amber-900'
              }`}
              title={`Matched ${match.matchedSkills.length} skill(s) from your resume`}
            >
              <Sparkles className="h-2.5 w-2.5" />
              {match.score}% Match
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

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {role.skills.map((skill) => {
          const isMatched = matchedSet.has(skill.toLowerCase());
          return (
            <span
              key={skill}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                isMatched
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                  : 'bg-slate-100/90 text-slate-700'
              }`}
            >
              {isMatched && <Check className="h-2.5 w-2.5 text-emerald-600" />}
              {skill}
            </span>
          );
        })}
      </div>

      {match && match.missingSkills.length > 0 && (
        <div className="mt-2.5 rounded-lg border border-amber-200/70 bg-amber-50/50 px-2.5 py-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wide text-amber-800">
                Missing:
              </span>
              {match.missingSkills.map((ms) => (
                <span
                  key={ms}
                  className="rounded border border-dashed border-amber-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-amber-900"
                >
                  {ms}
                </span>
              ))}
            </div>
            <a
              href={buildCourseraSkillUrl(match.missingSkills)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-700 hover:underline shrink-0"
            >
              Learn on Coursera
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
          </div>
        </div>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
            isAdzuna
              ? 'bg-amber-50 text-amber-800 border border-amber-200/70'
              : 'bg-emerald-50/90 text-emerald-700'
          }`}
        >
          <ShieldCheck className="h-3 w-3" />
          {isAdzuna ? 'Aggregator (Adzuna)' : formatSourceBadge(role.sourceList, role.sourceTier)}
        </span>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
        <span className="text-[11px] text-slate-400">Posted {role.postedAgo}</span>
        <div className="flex items-center gap-2.5">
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
