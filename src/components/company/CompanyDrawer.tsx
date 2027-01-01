import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Globe,
  GraduationCap,
  MapPin,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  trackActivityEvent,
  type AppliedJobRecord,
  type SponsoredSlot,
} from '../../lib/authService';
import { cacheGlobalCompany } from '../../lib/globalDirectory';
import { checkLiveAtsJobs, type LiveJobCheckResult } from '../../lib/liveJobCheck';
import { buildCourseraSkillUrl, computeJobMatch } from '../../lib/resumeMatcher';
import type { CompanyRecord } from '../../types/company';
import { NativeAdCard } from '../monetization/NativeAdCard';
import { formatSourceBadge } from '../monetization/PipelineAuditModal';
import { LayoffsTab } from './LayoffsTab';
import { LiveAtsBanner } from './LiveAtsBanner';
import { getApplySortRank, isAdzunaUrl, isDirectApplyLink, RoleCard } from './RoleCard';

type DrawerTab = 'fresher' | 'experienced' | 'internships' | 'hackathons' | 'layoffs';
type WorkModeFilter = 'All' | 'Remote' | 'Hybrid' | 'Onsite';

interface CompanyDrawerProps {
  company: CompanyRecord | null;
  isLoading?: boolean;
  preferredTab?: DrawerTab;
  isSaved?: boolean;
  appliedJobs?: Record<string, AppliedJobRecord>;
  sponsoredSlot?: SponsoredSlot | null;
  userId?: string | null;
  careerStatus?: string | null;
  userSkills?: string[];
  onToggleSave?: (company: CompanyRecord) => void;
  onTrackApplied?: (job: AppliedJobRecord) => void;
  onOpenResumeMatch?: () => void;
  onClose: () => void;
}

export function CompanyDrawer({
  company,
  isLoading = false,
  preferredTab,
  isSaved = false,
  appliedJobs = {},
  sponsoredSlot = null,
  userId = null,
  careerStatus = null,
  userSkills = [],
  onToggleSave,
  onTrackApplied,
  onOpenResumeMatch,
  onClose,
}: CompanyDrawerProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>('fresher');
  const [workModeFilter, setWorkModeFilter] = useState<WorkModeFilter>('All');
  const [directApplyOnly, setDirectApplyOnly] = useState(false);
  const [sortByMatch, setSortByMatch] = useState(true);
  const [liveCheck, setLiveCheck] = useState<LiveJobCheckResult | null>(null);
  const [isCheckingLive, setIsCheckingLive] = useState(false);
  const isOpen = Boolean(company) || isLoading;

  const syncedJobCount = company
    ? company.fresherRoles.length +
      (company.experiencedRoles?.length ?? 0) +
      company.internships.length
    : 0;

  useEffect(() => {
    setLiveCheck(null);
    setIsCheckingLive(false);
    setWorkModeFilter('All');
    setDirectApplyOnly(false);
    if (!company) return;

    if (preferredTab) setActiveTab(preferredTab);
    else if (company.fresherRoles.length > 0) setActiveTab('fresher');
    else if ((company.experiencedRoles?.length ?? 0) > 0) setActiveTab('experienced');
    else if (company.internships.length > 0) setActiveTab('internships');
    else if (company.hackathons.length > 0) setActiveTab('hackathons');
    else setActiveTab('fresher');

    if (syncedJobCount === 0) {
      let cancelled = false;
      setIsCheckingLive(true);
      checkLiveAtsJobs(company).then((res) => {
        if (cancelled) return;
        setLiveCheck(res);
        setIsCheckingLive(false);
        if (res.fresherRoles.length > 0) setActiveTab('fresher');
        else if (res.experiencedRoles.length > 0) setActiveTab('experienced');
        else if (res.internships.length > 0) setActiveTab('internships');

        if (res.provider !== 'none' && res.slug && company.id.startsWith('global-')) {
          cacheGlobalCompany(company, { provider: res.provider, slug: res.slug });
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [company, preferredTab, syncedJobCount]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const rawFresherRoles =
    company && company.fresherRoles.length > 0
      ? company.fresherRoles
      : (liveCheck?.fresherRoles ?? []);
  const rawExperiencedRoles =
    company && (company.experiencedRoles?.length ?? 0) > 0
      ? (company.experiencedRoles ?? [])
      : (liveCheck?.experiencedRoles ?? []);
  const rawInternships =
    company && company.internships.length > 0
      ? company.internships
      : (liveCheck?.internships ?? []);

  const hasAnyAdzunaRole =
    rawFresherRoles.some((r) => isAdzunaUrl(r.applyUrl)) ||
    rawExperiencedRoles.some((r) => isAdzunaUrl(r.applyUrl)) ||
    rawInternships.some((r) => isAdzunaUrl(r.applyUrl));

  const hasResumeSkills = userSkills.length > 0;

  const sortRoles = <T extends { title: string; skills: string[]; applyUrl?: string; sourceTier?: string }>(
    list: T[]
  ): T[] => {
    return [...list].sort((a, b) => {
      if (hasResumeSkills && sortByMatch) {
        const sa = computeJobMatch(userSkills, a)?.score ?? 0;
        const sb = computeJobMatch(userSkills, b)?.score ?? 0;
        if (sb !== sa) return sb - sa;
      }
      return getApplySortRank(a) - getApplySortRank(b);
    });
  };

  const effectiveFresherRoles = sortRoles(
    rawFresherRoles
      .filter((r) => (workModeFilter === 'All' ? true : r.mode === workModeFilter))
      .filter((r) => (directApplyOnly ? !isAdzunaUrl(r.applyUrl) : true))
  );

  const experiencedRoles = sortRoles(
    rawExperiencedRoles
      .filter((r) => (workModeFilter === 'All' ? true : r.mode === workModeFilter))
      .filter((r) => (directApplyOnly ? !isAdzunaUrl(r.applyUrl) : true))
  );

  const effectiveInternships = sortRoles(
    rawInternships.filter((r) => (directApplyOnly ? !isAdzunaUrl(r.applyUrl) : true))
  );

  const bestMatchScore = hasResumeSkills
    ? [...rawFresherRoles, ...rawExperiencedRoles, ...rawInternships].reduce((best, r) => {
        const s = computeJobMatch(userSkills, r)?.score ?? 0;
        return Math.max(best, s);
      }, 0)
    : null;

  const totalOpenings = rawFresherRoles.reduce((sum, role) => sum + role.openings, 0);
  const totalLiveRoles =
    rawFresherRoles.length + rawExperiencedRoles.length + rawInternships.length;

  const handleManualLiveCheck = () => {
    if (!company || isCheckingLive) return;
    setIsCheckingLive(true);
    checkLiveAtsJobs(company).then((res) => {
      setLiveCheck(res);
      setIsCheckingLive(false);
    });
  };

  return (
    <aside
      id="company-intelligence-drawer"
      aria-label="Company Intelligence Drawer"
      aria-hidden={!isOpen}
      className={`fixed bottom-0 left-0 right-0 z-30 h-[84dvh] w-full transition-all duration-300 ease-out md:top-3.5 md:bottom-3.5 md:left-auto md:right-3.5 md:h-auto md:w-[416px] ${
        isOpen
          ? 'translate-y-0 md:translate-x-0 opacity-100 pointer-events-auto'
          : 'translate-y-full md:translate-y-0 md:translate-x-[108%] opacity-0 pointer-events-none'
      }`}
    >
      {isLoading && !company && (
        <div className="bento-surface flex h-full flex-col justify-between rounded-t-3xl md:rounded-2xl p-5 animate-pulse">
          <div className="space-y-4">
            <div className="mx-auto mb-1 h-1 w-10 rounded-full bg-slate-300 md:hidden" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-xl bg-slate-200" />
                <div className="space-y-2">
                  <div className="h-3.5 w-36 rounded bg-slate-200" />
                  <div className="h-3 w-24 rounded bg-slate-100" />
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close company drawer"
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <div className="h-16 rounded-xl bg-slate-100" />
              <div className="h-16 rounded-xl bg-slate-100" />
              <div className="h-16 rounded-xl bg-slate-100" />
              <div className="h-16 rounded-xl bg-slate-100" />
            </div>
            <div className="h-28 rounded-xl bg-slate-100" />
            <div className="h-28 rounded-xl bg-slate-100" />
          </div>
          <div className="h-10 rounded-xl bg-slate-200" />
        </div>
      )}

      {company && (
        <div className="bento-surface flex h-full flex-col overflow-hidden rounded-t-3xl md:rounded-2xl">
          {/* Mobile drag handle */}
          <div className="flex justify-center pt-2.5 pb-0.5 md:hidden">
            <div className="h-1 w-10 rounded-full bg-slate-300" />
          </div>
          {/* Header */}
          <div className="border-b border-slate-200/80 px-4 pt-3 pb-3.5 md:px-5 md:pt-5 md:pb-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold text-white shadow-xs ${
                    company.layoffAlerts.length > 0 && company.hiringMomentum === 'Caution'
                      ? 'bg-rose-600'
                      : company.sector === 'IT'
                        ? 'bg-blue-700'
                        : 'bg-emerald-700'
                  }`}
                >
                  {company.shortCode}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                        company.sector === 'IT'
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {company.sector}
                    </span>
                    <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      {company.tier}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                        company.hiringMomentum === 'Active Hiring'
                          ? 'bg-emerald-50 text-emerald-700'
                          : company.hiringMomentum === 'Caution'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {company.hiringMomentum}
                    </span>
                    {company.directorySource === 'crowd_cached' && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                        <Globe className="h-2.5 w-2.5" />
                        Saved to Global Map
                      </span>
                    )}
                  </div>
                  <h2 className="mt-1.5 text-lg font-extrabold tracking-tight text-slate-900 leading-snug">
                    {company.name}
                  </h2>
                  <p className="text-xs font-medium text-slate-500">{company.industry}</p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {onToggleSave && (
                  <button
                    id="bookmark-company-btn"
                    type="button"
                    onClick={() => onToggleSave(company)}
                    aria-label={isSaved ? 'Remove from saved watchlist' : 'Save company to watchlist'}
                    title={isSaved ? 'Saved in Watchlist' : 'Save to Watchlist'}
                    className={`rounded-xl p-1.5 transition-colors cursor-pointer ${
                      isSaved
                        ? 'bg-amber-50 text-amber-600 hover:bg-amber-100'
                        : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                    }`}
                  >
                    <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-amber-500' : ''}`} />
                  </button>
                )}
                <button
                  id="close-drawer-btn"
                  type="button"
                  onClick={onClose}
                  aria-label="Close company drawer"
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-600">{company.tagline}</p>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-medium text-slate-500">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {company.hub}, {company.city}
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-slate-400" />
                {company.headcountIndia}
              </span>
            </div>
          </div>

          {/* 5-Tile Bento KPI Strip */}
          <div className="grid grid-cols-5 gap-1 border-b border-slate-200/80 bg-slate-50/70 px-3 py-2.5">
            {(
              [
                { key: 'fresher', icon: Briefcase, count: totalOpenings, label: 'Fresher', activeCls: 'bg-slate-900 text-white', subCls: 'text-slate-300' },
                { key: 'experienced', icon: Building2, count: rawExperiencedRoles.length, label: 'Exp', activeCls: 'bg-blue-700 text-white', subCls: 'text-blue-100' },
                { key: 'internships', icon: GraduationCap, count: effectiveInternships.length, label: 'Interns', activeCls: 'bg-sky-700 text-white', subCls: 'text-sky-100' },
                { key: 'hackathons', icon: Trophy, count: company.hackathons.length, label: 'Hacks', activeCls: 'bg-amber-600 text-white', subCls: 'text-amber-100' },
                { key: 'layoffs', icon: AlertTriangle, count: company.layoffAlerts.length, label: 'Alerts', activeCls: 'bg-rose-600 text-white', subCls: 'text-rose-100' },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  id={`drawer-tab-${tab.key}`}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`flex flex-col items-start rounded-xl px-2 py-2 text-left transition-all cursor-pointer ${
                    isActive
                      ? `${tab.activeCls} shadow-xs`
                      : 'bg-white text-slate-700 hover:bg-slate-100/80 border border-slate-200/70'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 opacity-80" />
                  <span className="mt-1.5 font-mono-data text-xs font-bold leading-none">
                    {tab.count}
                  </span>
                  <span className={`mt-1 text-[10px] font-semibold ${isActive ? tab.subCls : 'text-slate-500'}`}>
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Scrollable Content */}
          <div className="drawer-scroll flex-1 overflow-y-auto px-5 py-4 space-y-3">
            {syncedJobCount === 0 && (
              <LiveAtsBanner
                company={company}
                isCheckingLive={isCheckingLive}
                liveCheck={liveCheck}
                totalLiveRoles={totalLiveRoles}
                onManualLiveCheck={handleManualLiveCheck}
              />
            )}

            {(activeTab === 'fresher' || activeTab === 'experienced') &&
              (rawFresherRoles.length > 0 || rawExperiencedRoles.length > 0) && (
                <div className="flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50/80 p-1">
                  {(['All', 'Remote', 'Hybrid', 'Onsite'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setWorkModeFilter(mode)}
                      className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                        workModeFilter === mode
                          ? 'bg-slate-900 text-white shadow-2xs'
                          : 'text-slate-600 hover:bg-white hover:text-slate-900'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              )}

            {(activeTab === 'fresher' ||
              activeTab === 'experienced' ||
              activeTab === 'internships') &&
              hasAnyAdzunaRole && (
                <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-3 py-2">
                  <span className="text-[11px] font-medium text-slate-600">
                    Hide Adzuna redirect popups
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={directApplyOnly}
                    onClick={() => setDirectApplyOnly((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold transition-colors cursor-pointer ${
                      directApplyOnly
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <ShieldCheck className="h-3 w-3" />
                    <span>{directApplyOnly ? 'Direct Apply Only: ON' : 'Direct Apply Only'}</span>
                  </button>
                </div>
              )}

            {(activeTab === 'fresher' ||
              activeTab === 'experienced' ||
              activeTab === 'internships') &&
              totalLiveRoles > 0 &&
              onOpenResumeMatch && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200/80 bg-blue-50/60 px-3 py-2">
                  {hasResumeSkills ? (
                    <>
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-800">
                        <Sparkles className="h-3.5 w-3.5 text-blue-700" />
                        <span>
                          Best match here:{' '}
                          <strong className="font-mono-data text-emerald-700">
                            {bestMatchScore}%
                          </strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSortByMatch((v) => !v)}
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold transition-colors cursor-pointer ${
                            sortByMatch
                              ? 'bg-blue-700 text-white'
                              : 'bg-white text-slate-600 border border-slate-200'
                          }`}
                        >
                          {sortByMatch ? 'Best Match First' : 'Sort by Match'}
                        </button>
                        <button
                          type="button"
                          onClick={onOpenResumeMatch}
                          className="text-[10px] font-bold text-blue-700 hover:underline cursor-pointer"
                        >
                          Edit Skills
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="text-[11px] font-medium text-slate-700">
                        See your <strong>% Match</strong> &amp; missing skills for these roles
                      </span>
                      <button
                        type="button"
                        onClick={onOpenResumeMatch}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-blue-800 cursor-pointer"
                      >
                        <Sparkles className="h-3 w-3" />
                        Match Resume
                      </button>
                    </>
                  )}
                </div>
              )}

            {activeTab === 'fresher' &&
              (effectiveFresherRoles.length === 0 ? (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
                  No active fresher roles listed right now.
                </div>
              ) : (
                effectiveFresherRoles.map((role) => (
                  <RoleCard
                    key={role.id}
                    role={role}
                    companyId={company.id}
                    variant="fresher"
                    isApplied={appliedJobs[role.id]?.status === 'applied'}
                    userSkills={userSkills}
                    onTrackApplied={onTrackApplied}
                  />
                ))
              ))}

            {activeTab === 'experienced' &&
              (experiencedRoles.length === 0 ? (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
                  No active experienced roles listed right now.
                </div>
              ) : (
                experiencedRoles.map((role) => (
                  <RoleCard
                    key={role.id}
                    role={role}
                    companyId={company.id}
                    variant="experienced"
                    isApplied={appliedJobs[role.id]?.status === 'applied'}
                    userSkills={userSkills}
                    onTrackApplied={onTrackApplied}
                  />
                ))
              ))}

            {activeTab === 'internships' &&
              (effectiveInternships.length === 0 ? (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
                  No active internship tracks published for this cycle.
                </div>
              ) : (
                effectiveInternships.map((intern) => {
                  const isAdzuna = isAdzunaUrl(intern.applyUrl);
                  const isDirect = isDirectApplyLink(intern);
                  const match = computeJobMatch(userSkills, intern);
                  return (
                    <div
                      key={intern.id}
                      className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 leading-snug">
                          {intern.title}
                        </h3>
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
                          <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                            PPO: {intern.ppoChance}
                          </span>
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                        <span className="font-mono-data font-semibold text-slate-900">
                          {intern.stipendMonthly}
                        </span>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-600">{intern.duration}</span>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {intern.skills.map((skill) => {
                          const isMatched = Boolean(
                            match?.matchedSkills.some((ms) => ms.toLowerCase() === skill.toLowerCase())
                          );
                          const isMissing = Boolean(
                            match?.missingSkills.some((ms) => ms.toLowerCase() === skill.toLowerCase())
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
                            >
                              {isMissing && <span className="text-[10px] text-slate-400">+</span>}
                              {skill}
                            </span>
                          );
                        })}
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                            isAdzuna
                              ? 'bg-amber-50 text-amber-800 border border-amber-200/70'
                              : 'bg-emerald-50/90 text-emerald-700'
                          }`}
                        >
                          <ShieldCheck className="h-3 w-3" />
                          {isAdzuna
                            ? 'Aggregator (Adzuna)'
                            : formatSourceBadge(intern.sourceList, intern.sourceTier)}
                        </span>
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
                      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                        <span className="text-[11px] text-slate-400">Posted {intern.postedAgo}</span>
                        <a
                          href={intern.applyUrl}
                          target="_blank"
                          rel="noreferrer"
                          title={
                            isAdzuna
                              ? 'Opens Adzuna job page before forwarding to the employer form'
                              : 'Opens official company application portal directly'
                          }
                          className={`inline-flex items-center gap-1 text-xs font-semibold ${
                            isAdzuna
                              ? 'text-slate-600 hover:text-slate-900'
                              : 'text-sky-700 hover:text-sky-800'
                          }`}
                        >
                          {isAdzuna ? 'Via Adzuna' : isDirect ? 'Direct Apply' : 'Apply'}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  );
                })
              ))}

            {activeTab === 'hackathons' &&
              (company.hackathons.length === 0 ? (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
                  No open hackathons or hiring challenges right now.
                </div>
              ) : (
                company.hackathons.map((hack) => (
                  <div
                    key={hack.id}
                    className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 leading-snug">{hack.name}</h3>
                      <span className="shrink-0 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        {hack.status}
                      </span>
                    </div>
                    <p className="mt-1.5 font-mono-data text-xs font-semibold text-amber-900">
                      {hack.prizePool}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3 text-slate-400" />
                        Deadline: {hack.deadline}
                      </span>
                      <span>•</span>
                      <span>{hack.format}</span>
                    </div>
                    {hack.hiringTrack && (
                      <div className="mt-2 inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" />
                        Direct PPI / Hiring Track
                      </div>
                    )}
                    <div className="mt-3 flex justify-end border-t border-amber-200/60 pt-2.5">
                      <a
                        href={hack.registerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:text-amber-950"
                      >
                        Register
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                ))
              ))}

            {activeTab === 'layoffs' && (
              <LayoffsTab
                companyName={company.name}
                hub={company.hub}
                alerts={company.layoffAlerts}
              />
            )}

            <NativeAdCard
              slot={sponsoredSlot}
              userId={userId}
              careerStatus={careerStatus}
              companyId={company.id}
              city={company.city}
            />

            <div className="rounded-xl border border-slate-200/70 bg-slate-50/80 px-3.5 py-2.5 space-y-2">
              <div className="flex items-start gap-2 text-[11px] text-slate-500">
                <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span>{company.address}</span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-200/60 pt-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Employee Insights
                </span>
                <a
                  href={`https://www.glassdoor.co.in/Search/results.htm?keyword=${encodeURIComponent(company.name)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                >
                  <span>Glassdoor Reviews &amp; Salaries</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </div>

          {/* Footer CTA */}
          <div className="border-t border-slate-200/80 bg-white/80 px-5 py-3.5 flex items-center gap-2">
            {company.websiteUrl && (
              <a
                id="drawer-website-link"
                href={company.websiteUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() =>
                  trackActivityEvent({
                    userId,
                    eventType: 'website_click',
                    companyId: company.id,
                    targetLabel: company.name,
                    city: company.city,
                    careerStatus,
                  })
                }
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 hover:text-slate-900 shrink-0"
              >
                <span>Website</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <a
              id="drawer-careers-link"
              href={company.careersUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() =>
                trackActivityEvent({
                  userId,
                  eventType: 'apply_click',
                  companyId: company.id,
                  targetLabel: company.name,
                  city: company.city,
                  careerStatus,
                })
              }
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-slate-800"
            >
              <span>{company.name} Careers &amp; Apply</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      )}
    </aside>
  );
}
