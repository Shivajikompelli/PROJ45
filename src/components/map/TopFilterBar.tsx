import { useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Briefcase,
  Building2,
  ChevronDown,
  Database,
  Globe,
  GraduationCap,
  LogIn,
  LogOut,
  MapPin,
  Radar,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  UserCircle2,
} from 'lucide-react';
import { CITY_VIEWPORTS } from '../../data/cities';
import type { UserProfile } from '../../lib/authService';
import type { CityKey, CompanyRecord, FilterState, Sector } from '../../types/company';
import { GlobalSearchBox } from './GlobalSearchBox';
import { MobileFilterSheet, type SignalToggleKey } from './MobileFilterSheet';

interface TopFilterBarProps {
  filters: FilterState;
  visibleCount: number;
  totalOpenings: number;
  isDrawerOpen: boolean;
  signalCounts: {
    hiringOnly: number;
    savedOnly: number;
    fresher: number;
    internship: number;
    hackathons: number;
    globalOnline: number;
    layoffAlerts: number;
  };
  globalResults: CompanyRecord[];
  isSearchingGlobal: boolean;
  isAuthenticated: boolean;
  userProfile: UserProfile | null;
  resumeSkillCount: number;
  onCitySelect: (city: CityKey) => void;
  onSectorChange: (sector: 'All' | Sector) => void;
  onToggleSignal: (key: SignalToggleKey) => void;
  onSearchChange: (value: string) => void;
  onSelectGlobalCompany: (company: CompanyRecord) => void;
  onResetFilters: () => void;
  onOpenAuditModal: () => void;
  onOpenResumeMatch: () => void;
  onOpenAuthModal: () => void;
  onOpenProfileModal: () => void;
  onSignOut: () => void;
}

const SECTORS: Array<'All' | Sector> = ['All', 'IT', 'Non-IT'];

export function TopFilterBar({
  filters,
  visibleCount,
  totalOpenings,
  isDrawerOpen,
  signalCounts,
  globalResults,
  isSearchingGlobal,
  isAuthenticated,
  userProfile,
  resumeSkillCount,
  onCitySelect,
  onSectorChange,
  onToggleSignal,
  onSearchChange,
  onSelectGlobalCompany,
  onResetFilters,
  onOpenAuditModal,
  onOpenResumeMatch,
  onOpenAuthModal,
  onOpenProfileModal,
  onSignOut,
}: TopFilterBarProps) {
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);

  const activeFilterCount =
    (filters.sector !== 'All' ? 1 : 0) +
    (filters.hiringOnly ? 1 : 0) +
    (filters.savedOnly ? 1 : 0) +
    (filters.fresher ? 1 : 0) +
    (filters.internship ? 1 : 0) +
    (filters.hackathons ? 1 : 0) +
    (filters.globalOnline ? 1 : 0) +
    (filters.layoffAlerts ? 1 : 0);

  const hasActiveFilters = activeFilterCount > 0 || filters.searchQuery.trim().length > 0;
  const activeCityLabel =
    CITY_VIEWPORTS.find((c) => c.key === filters.city)?.label ?? filters.city;
  const userInitial = (userProfile?.fullName?.trim()?.[0] || 'U').toUpperCase();

  return (
    <>
      <header
        className={`pointer-events-none fixed top-2.5 left-2.5 right-2.5 md:top-3.5 md:left-3.5 md:right-3.5 z-20 flex flex-col gap-2 md:gap-2.5 transition-all duration-300 ${
          isDrawerOpen ? 'lg:pr-[432px]' : ''
        }`}
      >
        {/* ==================== MOBILE DOCK (< md): Ultra-Compact 2-Row Google Maps UI ==================== */}
        <div className="flex flex-col gap-2 md:hidden">
          {/* Mobile Row 1: Unified Floating Search + Filters + Account Pill */}
          <div className="bento-surface pointer-events-auto flex h-12 items-center gap-2 rounded-2xl px-2 shadow-md">
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs"
              title="HireRadar Global Map"
            >
              <Radar className="h-4 w-4" />
            </div>

            <GlobalSearchBox
              query={filters.searchQuery}
              globalResults={globalResults}
              isSearchingGlobal={isSearchingGlobal}
              embedded
              onChange={onSearchChange}
              onSelectGlobalCompany={onSelectGlobalCompany}
            />

            <button
              id="mobile-open-filters-btn"
              type="button"
              onClick={() => setIsMobileSheetOpen(true)}
              aria-label="Open filters and city hubs"
              className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                activeFilterCount > 0
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {activeFilterCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-blue-600 px-1 font-mono-data text-[9px] font-bold text-white ring-2 ring-white">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {isAuthenticated ? (
              <button
                id="mobile-open-profile-btn"
                type="button"
                onClick={onOpenProfileModal}
                aria-label="Open profile dashboard"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-xs font-extrabold text-white shadow-xs active:scale-95"
              >
                {userInitial}
              </button>
            ) : (
              <button
                id="mobile-open-auth-btn"
                type="button"
                onClick={onOpenAuthModal}
                style={{ backgroundColor: '#0f172a', color: '#ffffff' }}
                className="flex h-8 shrink-0 items-center gap-1 rounded-xl px-2.5 text-[11px] font-bold shadow-xs active:scale-95"
              >
                <LogIn className="h-3 w-3 text-sky-400" />
                <span>Sign In</span>
              </button>
            )}
          </div>

          {/* Mobile Row 2: Single Scrollable Quick-Filter Strip */}
          <div className="no-scrollbar pointer-events-auto flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setIsMobileSheetOpen(true)}
              className="bento-surface flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-bold text-slate-900 shadow-xs active:scale-95"
            >
              <MapPin className="h-3 w-3 text-blue-700" />
              <span>{activeCityLabel}</span>
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </button>

            <button
              id="mobile-resume-match-btn"
              type="button"
              onClick={onOpenResumeMatch}
              className={`flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-bold shadow-xs transition-all active:scale-95 ${
                resumeSkillCount > 0
                  ? 'bg-blue-700 text-white'
                  : 'bento-surface text-blue-700'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              <span>{resumeSkillCount > 0 ? `Match (${resumeSkillCount})` : 'Resume Match'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSignal('hiringOnly')}
              aria-pressed={filters.hiringOnly}
              className={`flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-bold shadow-xs transition-all active:scale-95 ${
                filters.hiringOnly
                  ? 'bg-emerald-700 text-white'
                  : 'bento-surface text-emerald-800'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              <span>Hiring</span>
              <span className="font-mono-data text-[10px] opacity-80">
                {signalCounts.hiringOnly}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSignal('fresher')}
              aria-pressed={filters.fresher}
              className={`flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-bold shadow-xs transition-all active:scale-95 ${
                filters.fresher ? 'bg-slate-900 text-white' : 'bento-surface text-slate-700'
              }`}
            >
              <Briefcase className="h-3 w-3" />
              <span>Fresher</span>
              <span className="font-mono-data text-[10px] opacity-75">
                {signalCounts.fresher}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSignal('internship')}
              aria-pressed={filters.internship}
              className={`flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-bold shadow-xs transition-all active:scale-95 ${
                filters.internship ? 'bg-sky-700 text-white' : 'bento-surface text-slate-700'
              }`}
            >
              <GraduationCap className="h-3 w-3" />
              <span>Interns</span>
              <span className="font-mono-data text-[10px] opacity-75">
                {signalCounts.internship}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSignal('hackathons')}
              aria-pressed={filters.hackathons}
              className={`flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-bold shadow-xs transition-all active:scale-95 ${
                filters.hackathons ? 'bg-amber-600 text-white' : 'bento-surface text-slate-700'
              }`}
            >
              <Trophy className="h-3 w-3" />
              <span>Hackathons</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSignal('savedOnly')}
              aria-pressed={filters.savedOnly}
              className={`flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-bold shadow-xs transition-all active:scale-95 ${
                filters.savedOnly ? 'bg-amber-600 text-white' : 'bento-surface text-slate-700'
              }`}
            >
              <Bookmark className="h-3 w-3" />
              <span>Saved</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSignal('layoffAlerts')}
              aria-pressed={filters.layoffAlerts}
              className={`flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-bold shadow-xs transition-all active:scale-95 ${
                filters.layoffAlerts ? 'bg-rose-600 text-white' : 'bento-surface text-rose-700'
              }`}
            >
              <AlertTriangle className="h-3 w-3" />
              <span>Layoffs</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="bento-surface flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-bold text-slate-700 shadow-xs"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* ==================== DESKTOP DOCK (>= md): Full 2-Row Bento Navigation ==================== */}
        <div className="hidden md:flex md:flex-col md:gap-2.5">
          {/* Row 1: Structured 3-Zone Floating Navigation Dock */}
          <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Left Zone: Brand + Live Telemetry + Worldwide Search */}
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="bento-surface pointer-events-auto flex h-11 items-center gap-3 rounded-2xl px-3.5">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
                <Radar className="h-4 w-4" />
              </div>
              <div className="leading-none">
                <h1 className="text-sm font-extrabold tracking-tight text-slate-900">
                  HireRadar
                </h1>
                <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Global Map
                </p>
              </div>
            </div>

            <div className="h-5 w-px bg-slate-200" />

            <div className="flex items-baseline gap-1.5 font-mono-data">
              <span className="text-xs font-bold text-slate-900">{visibleCount}</span>
              <span className="text-[11px] text-slate-500">cos</span>
              <span className="text-slate-300">·</span>
              <span className="text-xs font-bold text-blue-700">{totalOpenings}</span>
              <span className="text-[11px] text-slate-500">roles</span>
            </div>
          </div>

          <GlobalSearchBox
            query={filters.searchQuery}
            globalResults={globalResults}
            isSearchingGlobal={isSearchingGlobal}
            onChange={onSearchChange}
            onSelectGlobalCompany={onSelectGlobalCompany}
          />
        </div>

        {/* Center Zone: City Quick-Jump Hub Switcher */}
        <nav
          aria-label="City quick-jump navigation"
          className="bento-surface no-scrollbar pointer-events-auto flex h-11 max-w-full items-center gap-1 overflow-x-auto rounded-2xl px-1.5"
        >
          <MapPin className="ml-1.5 mr-0.5 h-3.5 w-3.5 text-slate-400 shrink-0 hidden xl:block" />
          {CITY_VIEWPORTS.map((city) => {
            const isActive = filters.city === city.key;
            return (
              <button
                key={city.key}
                id={`city-pill-${city.key.toLowerCase()}`}
                type="button"
                onClick={() => onCitySelect(city.key)}
                className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {city.label}
              </button>
            );
          })}
        </nav>

        {/* Right Zone: Anchored Directory Link + Prominent High-Contrast Sign In / Account Pill */}
        <div className="pointer-events-auto flex items-center gap-2 ml-auto">
          <a
            href="/jobs/hyderabad"
            className="bento-surface hidden xl:inline-flex h-11 items-center gap-1.5 rounded-2xl px-3.5 text-xs font-semibold text-slate-700 hover:bg-white hover:text-slate-900 transition-colors"
            title="Browse structured SEO job tables by city"
          >
            <Building2 className="h-3.5 w-3.5 text-slate-500" />
            <span>Directory</span>
          </a>

          {isAuthenticated ? (
            <div className="bento-surface flex h-11 items-center gap-1 rounded-2xl px-1.5">
              <button
                id="open-profile-btn"
                type="button"
                onClick={onOpenProfileModal}
                className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
                title="Edit your career profile & DPDP consent preferences"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-700 text-white">
                  <UserCircle2 className="h-4 w-4" />
                </div>
                <span className="max-w-[96px] truncate">
                  {userProfile?.fullName?.split(' ')[0] || 'My Profile'}
                </span>
              </button>
              <div className="h-4 w-px bg-slate-200" />
              <button
                id="sign-out-btn"
                type="button"
                onClick={onSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              id="open-auth-btn"
              type="button"
              onClick={onOpenAuthModal}
              style={{ backgroundColor: '#0f172a', color: '#ffffff' }}
              className="flex h-11 items-center gap-2 rounded-2xl px-4 text-xs font-bold shadow-lg ring-1 ring-white/20 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5 text-sky-400" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Categorized Filter Ribbon (Sector | Hiring Signals | Events & Alerts | Sync Status) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 max-w-full">
          {/* Sector Segmented Control */}
          <div
            role="group"
            aria-label="Sector filter"
            className="bento-surface pointer-events-auto flex h-9 items-center gap-0.5 rounded-2xl p-1"
          >
            {SECTORS.map((sector) => {
              const isActive = filters.sector === sector;
              return (
                <button
                  key={sector}
                  id={`sector-filter-${sector.toLowerCase()}`}
                  type="button"
                  onClick={() => onSectorChange(sector)}
                  className={`rounded-xl px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                    isActive
                      ? sector === 'IT'
                        ? 'bg-blue-700 text-white shadow-xs'
                        : sector === 'Non-IT'
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {sector}
                </button>
              );
            })}
          </div>

          {/* Hiring & Watchlist Signals */}
          <div
            role="group"
            aria-label="Hiring signal toggles"
            className="bento-surface no-scrollbar pointer-events-auto flex h-9 max-w-full items-center gap-1 overflow-x-auto rounded-2xl p-1"
          >
            <button
              id="toggle-hiring-only"
              type="button"
              onClick={() => onToggleSignal('hiringOnly')}
              aria-pressed={filters.hiringOnly}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                filters.hiringOnly
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-emerald-800 hover:bg-emerald-50'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Hiring Now</span>
              <span
                className={`font-mono-data text-[10px] ${
                  filters.hiringOnly ? 'text-emerald-100' : 'text-emerald-600/80'
                }`}
              >
                {signalCounts.hiringOnly}
              </span>
            </button>

            <button
              id="toggle-fresher"
              type="button"
              onClick={() => onToggleSignal('fresher')}
              aria-pressed={filters.fresher}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                filters.fresher
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Briefcase className="h-3.5 w-3.5" />
              <span>Fresher</span>
              <span
                className={`font-mono-data text-[10px] ${
                  filters.fresher ? 'text-slate-300' : 'text-slate-400'
                }`}
              >
                {signalCounts.fresher}
              </span>
            </button>

            <button
              id="toggle-internship"
              type="button"
              onClick={() => onToggleSignal('internship')}
              aria-pressed={filters.internship}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                filters.internship
                  ? 'bg-sky-700 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5" />
              <span>Internship</span>
              <span
                className={`font-mono-data text-[10px] ${
                  filters.internship ? 'text-sky-200' : 'text-slate-400'
                }`}
              >
                {signalCounts.internship}
              </span>
            </button>

            <button
              id="toggle-saved-only"
              type="button"
              onClick={() => onToggleSignal('savedOnly')}
              aria-pressed={filters.savedOnly}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                filters.savedOnly
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span>Saved</span>
              <span
                className={`font-mono-data text-[10px] ${
                  filters.savedOnly ? 'text-amber-100' : 'text-slate-400'
                }`}
              >
                {signalCounts.savedOnly}
              </span>
            </button>

            <div className="mx-0.5 h-4 w-px bg-slate-200 shrink-0" />

            <button
              id="toggle-hackathons"
              type="button"
              onClick={() => onToggleSignal('hackathons')}
              aria-pressed={filters.hackathons}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                filters.hackathons
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>Hackathons</span>
              <span
                className={`font-mono-data text-[10px] ${
                  filters.hackathons ? 'text-amber-100' : 'text-slate-400'
                }`}
              >
                {signalCounts.hackathons}
              </span>
            </button>

            <button
              id="toggle-global-online"
              type="button"
              onClick={() => onToggleSignal('globalOnline')}
              aria-pressed={filters.globalOnline}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                filters.globalOnline
                  ? 'bg-indigo-700 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>Global Online</span>
              <span
                className={`font-mono-data text-[10px] ${
                  filters.globalOnline ? 'text-indigo-200' : 'text-slate-400'
                }`}
              >
                {signalCounts.globalOnline}
              </span>
            </button>

            <button
              id="toggle-layoff-alerts"
              type="button"
              onClick={() => onToggleSignal('layoffAlerts')}
              aria-pressed={filters.layoffAlerts}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                filters.layoffAlerts
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-rose-700 hover:bg-rose-50'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Layoffs</span>
              <span
                className={`font-mono-data text-[10px] ${
                  filters.layoffAlerts ? 'text-rose-100' : 'text-rose-400'
                }`}
              >
                {signalCounts.layoffAlerts}
              </span>
            </button>
          </div>
        </div>

        {/* Right-Aligned Utility Pills: Sync Status + Reset */}
        <div className="pointer-events-auto flex items-center gap-2 ml-auto">
          {hasActiveFilters && (
            <button
              id="reset-filters-btn"
              type="button"
              onClick={onResetFilters}
              className="bento-surface flex h-9 items-center gap-1 rounded-2xl px-3 text-xs font-semibold text-slate-700 hover:bg-white hover:text-slate-900 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          )}
          <button
            id="open-resume-match-btn"
            type="button"
            onClick={onOpenResumeMatch}
            className={`flex h-9 items-center gap-1.5 rounded-2xl px-3 text-xs font-bold transition-colors cursor-pointer ${
              resumeSkillCount > 0
                ? 'bg-blue-700 text-white shadow-xs hover:bg-blue-800'
                : 'bento-surface text-blue-700 hover:bg-white'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {resumeSkillCount > 0 ? `Resume Match (${resumeSkillCount})` : 'Resume Match'}
            </span>
          </button>
          <button
            id="open-audit-modal-btn"
            type="button"
            onClick={onOpenAuditModal}
            className="bento-surface flex h-9 items-center gap-1.5 rounded-2xl px-3 text-xs font-semibold text-slate-600 hover:bg-white hover:text-slate-900 transition-colors cursor-pointer"
          >
            <Database className="h-3.5 w-3.5 text-slate-400" />
            <span>Sync Status</span>
          </button>
        </div>
      </div>
        </div>
      </header>

      <MobileFilterSheet
        isOpen={isMobileSheetOpen}
        filters={filters}
        visibleCount={visibleCount}
        totalOpenings={totalOpenings}
        hasActiveFilters={hasActiveFilters}
        signalCounts={signalCounts}
        onCitySelect={onCitySelect}
        onSectorChange={onSectorChange}
        onToggleSignal={onToggleSignal}
        onResetFilters={onResetFilters}
        onOpenAuditModal={onOpenAuditModal}
        onClose={() => setIsMobileSheetOpen(false)}
      />
    </>
  );
}
