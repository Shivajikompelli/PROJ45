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
  Loader2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  trackActivityEvent,
  type AppliedJobRecord,
  type SponsoredSlot,
} from '../lib/authService';
import { cacheGlobalCompany } from '../lib/globalDirectory';
import { checkLiveAtsJobs, type LiveJobCheckResult } from '../lib/liveJobCheck';
import type { CompanyRecord } from '../types/company';
import { NativeAdCard } from './NativeAdCard';
import { formatSourceBadge } from './PipelineAuditModal';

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
  onToggleSave?: (company: CompanyRecord) => void;
  onTrackApplied?: (job: AppliedJobRecord) => void;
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
  onToggleSave,
  onTrackApplied,
  onClose,
}: CompanyDrawerProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>('fresher');
  const [workModeFilter, setWorkModeFilter] = useState<WorkModeFilter>('All');
  const [liveCheck, setLiveCheck] = useState<LiveJobCheckResult | null>(null);
  const [isCheckingLive, setIsCheckingLive] = useState(false);
  const isOpen = Boolean(company) || isLoading;

  const syncedJobCount = company
    ? company.fresherRoles.length + (company.experiencedRoles?.length ?? 0) + company.internships.length
    : 0;

  // Reset tab & run automatic live ATS job check for directory companies with 0 synced jobs
  useEffect(() => {
    setLiveCheck(null);
    setIsCheckingLive(false);
    setWorkModeFilter('All');
    if (!company) return;

    if (preferredTab) {
      setActiveTab(preferredTab);
    } else if (company.fresherRoles.length > 0) {
      setActiveTab('fresher');
    } else if ((company.experiencedRoles?.length ?? 0) > 0) {
      setActiveTab('experienced');
    } else if (company.internships.length > 0) {
      setActiveTab('internships');
    } else if (company.hackathons.length > 0) {
      setActiveTab('hackathons');
    } else {
      setActiveTab('fresher');
    }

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

        // Also persist auto-detected ATS provider/slug back into Supabase for global companies
        if (res.provider !== 'none' && res.slug && company.id.startsWith('global-')) {
          cacheGlobalCompany(company, { provider: res.provider, slug: res.slug });
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [company, preferredTab, syncedJobCount]);

  // Close drawer on Escape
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
  const effectiveInternships =
    company && company.internships.length > 0
      ? company.internships
      : (liveCheck?.internships ?? []);

  const effectiveFresherRoles =
    workModeFilter === 'All'
      ? rawFresherRoles
      : rawFresherRoles.filter((r) => r.mode === workModeFilter);
  const experiencedRoles =
    workModeFilter === 'All'
      ? rawExperiencedRoles
      : rawExperiencedRoles.filter((r) => r.mode === workModeFilter);

  const totalOpenings = rawFresherRoles.reduce((sum, role) => sum + role.openings, 0);
  const totalLiveRoles =
    rawFresherRoles.length + rawExperiencedRoles.length + effectiveInternships.length;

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
      className={`fixed top-3.5 bottom-3.5 right-3.5 z-30 w-[calc(100%-1.75rem)] max-w-[416px] transition-all duration-300 ease-out ${
        isOpen
          ? 'translate-x-0 opacity-100 pointer-events-auto'
          : 'translate-x-[108%] opacity-0 pointer-events-none'
      }`}
    >
      {isLoading && !company && (
        <div className="bento-surface flex h-full flex-col justify-between rounded-2xl p-5 animate-pulse">
          <div className="space-y-4">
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
        <div className="bento-surface flex h-full flex-col overflow-hidden rounded-2xl">
          {/* Header */}
          <div className="border-b border-slate-200/80 px-5 pt-5 pb-4">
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
                {company.headcountIndia} India
              </span>
            </div>
          </div>

          {/* 5-Tile Bento KPI Strip */}
          <div className="grid grid-cols-5 gap-1 border-b border-slate-200/80 bg-slate-50/70 px-3 py-2.5">
            <button
              id="drawer-tab-fresher"
              type="button"
              onClick={() => setActiveTab('fresher')}
              className={`flex flex-col items-start rounded-xl px-2 py-2 text-left transition-all cursor-pointer ${
                activeTab === 'fresher'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-100/80 border border-slate-200/70'
              }`}
            >
              <Briefcase className="h-3.5 w-3.5 opacity-80" />
              <span className="mt-1.5 font-mono-data text-xs font-bold leading-none">
                {totalOpenings}
              </span>
              <span
                className={`mt-1 text-[10px] font-semibold ${
                  activeTab === 'fresher' ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                Fresher
              </span>
            </button>

            <button
              id="drawer-tab-experienced"
              type="button"
              onClick={() => setActiveTab('experienced')}
              className={`flex flex-col items-start rounded-xl px-2 py-2 text-left transition-all cursor-pointer ${
                activeTab === 'experienced'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-100/80 border border-slate-200/70'
              }`}
            >
              <Building2 className="h-3.5 w-3.5 opacity-80" />
              <span className="mt-1.5 font-mono-data text-xs font-bold leading-none">
                {experiencedRoles.length}
              </span>
              <span
                className={`mt-1 text-[10px] font-semibold ${
                  activeTab === 'experienced' ? 'text-blue-100' : 'text-slate-500'
                }`}
              >
                Exp
              </span>
            </button>

            <button
              id="drawer-tab-internships"
              type="button"
              onClick={() => setActiveTab('internships')}
              className={`flex flex-col items-start rounded-xl px-2 py-2 text-left transition-all cursor-pointer ${
                activeTab === 'internships'
                  ? 'bg-sky-700 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-100/80 border border-slate-200/70'
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5 opacity-80" />
              <span className="mt-1.5 font-mono-data text-xs font-bold leading-none">
                {effectiveInternships.length}
              </span>
              <span
                className={`mt-1 text-[10px] font-semibold ${
                  activeTab === 'internships' ? 'text-sky-100' : 'text-slate-500'
                }`}
              >
                Interns
              </span>
            </button>

            <button
              id="drawer-tab-hackathons"
              type="button"
              onClick={() => setActiveTab('hackathons')}
              className={`flex flex-col items-start rounded-xl px-2 py-2 text-left transition-all cursor-pointer ${
                activeTab === 'hackathons'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-100/80 border border-slate-200/70'
              }`}
            >
              <Trophy className="h-3.5 w-3.5 opacity-80" />
              <span className="mt-1.5 font-mono-data text-xs font-bold leading-none">
                {company.hackathons.length}
              </span>
              <span
                className={`mt-1 text-[10px] font-semibold ${
                  activeTab === 'hackathons' ? 'text-amber-100' : 'text-slate-500'
                }`}
              >
                Hacks
              </span>
            </button>

            <button
              id="drawer-tab-layoffs"
              type="button"
              onClick={() => setActiveTab('layoffs')}
              className={`flex flex-col items-start rounded-xl px-2 py-2 text-left transition-all cursor-pointer ${
                activeTab === 'layoffs'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : company.layoffAlerts.length > 0
                    ? 'bg-rose-50/90 text-rose-700 hover:bg-rose-100/80 border border-rose-200/80'
                    : 'bg-white text-slate-700 hover:bg-slate-100/80 border border-slate-200/70'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5 opacity-80" />
              <span className="mt-1.5 font-mono-data text-xs font-bold leading-none">
                {company.layoffAlerts.length}
              </span>
              <span
                className={`mt-1 text-[10px] font-semibold ${
                  activeTab === 'layoffs'
                    ? 'text-rose-100'
                    : company.layoffAlerts.length > 0
                      ? 'text-rose-600'
                      : 'text-slate-500'
                }`}
              >
                Alerts
              </span>
            </button>
          </div>

          {/* Scrollable Intelligence Content */}
          <div className="drawer-scroll flex-1 overflow-y-auto px-5 py-4 space-y-3">
            {/* Live On-Demand ATS Job Availability Banner for Directory Companies */}
            {syncedJobCount === 0 && (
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
                      onClick={handleManualLiveCheck}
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
                        onClick={handleManualLiveCheck}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 hover:bg-slate-200/70 cursor-pointer"
                      >
                        <RefreshCw className="h-2.5 w-2.5" />
                        Re-check
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      {totalLiveRoles === 0
                        ? `${company.name} hosts jobs on a custom portal. Check live openings directly:`
                        : ''}
                    </p>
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
            )}

            {/* Work Mode Filter Pill Bar for Fresher & Experienced Tabs */}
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

            {activeTab === 'experienced' && (
              <>
                {experiencedRoles.length === 0 ? (
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
                    No active experienced roles listed right now.
                  </div>
                ) : (
                  experiencedRoles.map((role) => (
                    <div
                      key={role.id}
                      className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs transition-colors hover:border-slate-300"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 leading-snug">
                          {role.title}
                        </h3>
                        <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {role.mode}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                        <span className="font-mono-data font-semibold text-blue-700">
                          {role.ctcLpa}
                        </span>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-600 font-medium">{role.batch}</span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {role.skills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-md bg-slate-100/90 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50/90 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          <ShieldCheck className="h-3 w-3" />
                          {formatSourceBadge(role.sourceList, role.sourceTier)}
                        </span>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                        <span className="text-[11px] text-slate-400">Posted {role.postedAgo}</span>
                        <a
                          href={role.applyUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800"
                        >
                          Apply
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  ))
                )}
              </>
            )}
            {activeTab === 'fresher' && (
              <>
                {effectiveFresherRoles.length === 0 ? (
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
                    No active fresher roles listed right now.
                  </div>
                ) : (
                  effectiveFresherRoles.map((role) => (
                    <div
                      key={role.id}
                      className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs transition-colors hover:border-slate-300"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 leading-snug">
                          {role.title}
                        </h3>
                        <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {role.mode}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                        <span className="font-mono-data font-semibold text-emerald-700">
                          {role.ctcLpa}
                        </span>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-600 font-medium">Batch {role.batch}</span>
                        <span className="text-slate-400">•</span>
                        <span className="font-mono-data text-slate-500">
                          {role.openings} openings
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {role.skills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-md bg-slate-100/90 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50/90 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          <ShieldCheck className="h-3 w-3" />
                          {formatSourceBadge(role.sourceList, role.sourceTier)}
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
                                  companyId: company.id,
                                  jobTitle: role.title,
                                  status: appliedJobs[role.id]?.status === 'applied' ? 'saved' : 'applied',
                                  applyUrl: role.applyUrl,
                                })
                              }
                              className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                                appliedJobs[role.id]?.status === 'applied'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {appliedJobs[role.id]?.status === 'applied' ? 'Applied ✓' : 'Track'}
                            </button>
                          )}
                          <a
                            href={role.applyUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800"
                          >
                            Apply
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </>
            )}

            {activeTab === 'internships' && (
              <>
                {effectiveInternships.length === 0 ? (
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
                    No active internship tracks published for this cycle.
                  </div>
                ) : (
                  effectiveInternships.map((intern) => (
                    <div
                      key={intern.id}
                      className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 leading-snug">
                          {intern.title}
                        </h3>
                        <span className="shrink-0 rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                          PPO: {intern.ppoChance}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                        <span className="font-mono-data font-semibold text-slate-900">
                          {intern.stipendMonthly}
                        </span>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-600">{intern.duration}</span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {intern.skills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-md bg-slate-100/90 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50/90 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          <ShieldCheck className="h-3 w-3" />
                          {formatSourceBadge(intern.sourceList, intern.sourceTier)}
                        </span>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                        <span className="text-[11px] text-slate-400">Posted {intern.postedAgo}</span>
                        <a
                          href={intern.applyUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-800"
                        >
                          Apply
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  ))
                )}
              </>
            )}

            {activeTab === 'hackathons' && (
              <>
                {company.hackathons.length === 0 ? (
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
                    No active hackathons or hiring challenges right now.
                  </div>
                ) : (
                  company.hackathons.map((hack) => (
                    <div
                      key={hack.id}
                      className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 leading-snug">
                          {hack.name}
                        </h3>
                        <span
                          className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            hack.status === 'Closing Soon'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {hack.status}
                        </span>
                      </div>

                      <p className="mt-2 font-mono-data text-xs font-semibold text-amber-800">
                        {hack.prizePool}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          Due {hack.deadline}
                        </span>
                        <span>•</span>
                        <span>{hack.format}</span>
                      </div>

                      {hack.hiringTrack && (
                        <div className="mt-2.5 inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Direct Hiring / PPI Track Included
                        </div>
                      )}

                      <div className="mt-3 flex justify-end border-t border-amber-200/60 pt-2.5">
                        <a
                          href={hack.registerUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:text-amber-900"
                        >
                          Register Challenge
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  ))
                )}
              </>
            )}

            {activeTab === 'layoffs' && (
              <>
                {company.layoffAlerts.length === 0 ? (
                  <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4">
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-700 mt-0.5" />
                      <div>
                        <h3 className="text-xs font-bold text-emerald-900">
                          No Active Layoff Alerts
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-emerald-800/80">
                          No recent workforce reduction signals detected for {company.name} across{' '}
                          {company.hub}. Hiring outlook appears stable.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  company.layoffAlerts.map((alert) => (
                    <div
                      key={alert.id}
                      className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                            alert.severity === 'High'
                              ? 'bg-rose-600 text-white'
                              : alert.severity === 'Medium'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          <AlertTriangle className="h-3 w-3" />
                          {alert.severity} Severity
                        </span>
                        <span className="font-mono-data text-[11px] font-medium text-slate-500">
                          {alert.date}
                        </span>
                      </div>

                      <h3 className="mt-2 text-xs font-bold text-slate-900">
                        Affected: {alert.affectedUnits}
                      </h3>
                      <p className="mt-0.5 font-mono-data text-[11px] font-semibold text-rose-700">
                        Est. Impact: {alert.estimatedImpact}
                      </p>
                      <p className="mt-2 text-xs leading-relaxed text-slate-700">{alert.summary}</p>
                      <p className="mt-2.5 text-[10px] font-medium text-slate-400">
                        Source: {alert.source}
                      </p>
                    </div>
                  ))
                )}
              </>
            )}

            {/* Non-Intrusive Contextual Native Sponsor / Partner Card */}
            <NativeAdCard
              slot={sponsoredSlot}
              userId={userId}
              careerStatus={careerStatus}
              companyId={company.id}
              city={company.city}
            />

            {/* Campus Address Card */}
            <div className="rounded-xl border border-slate-200/70 bg-slate-50/80 px-3.5 py-2.5">
              <div className="flex items-start gap-2 text-[11px] text-slate-500">
                <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span>{company.address}</span>
              </div>
            </div>
          </div>

          {/* Footer CTA: Official Website + Direct Careers / Apply */}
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
