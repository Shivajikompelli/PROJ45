import { useEffect, useRef, useState } from 'react';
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
  const [isCityMenuOpen, setIsCityMenuOpen] = useState(false);
  const [isMoreFiltersOpen, setIsMoreFiltersOpen] = useState(false);
  const cityMenuRef = useRef<HTMLDivElement | null>(null);
  const moreFiltersRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (cityMenuRef.current && !cityMenuRef.current.contains(target)) {
        setIsCityMenuOpen(false);
      }
      if (moreFiltersRef.current && !moreFiltersRef.current.contains(target)) {
        setIsMoreFiltersOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const secondaryFilterCount =
    (filters.sector !== 'All' ? 1 : 0) +
    (filters.hackathons ? 1 : 0) +
    (filters.globalOnline ? 1 : 0) +
    (filters.layoffAlerts ? 1 : 0);

  const activeFilterCount =
    secondaryFilterCount +
    (filters.hiringOnly ? 1 : 0) +
    (filters.savedOnly ? 1 : 0) +
    (filters.fresher ? 1 : 0) +
    (filters.internship ? 1 : 0);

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

        {/* ==================== DESKTOP DOCK (>= md): Single Compact Row ==================== */}
        <div className="hidden md:flex items-center gap-2">
          {/* Brand + Compact Counts + Global Search */}
          <div className="bento-surface pointer-events-auto flex h-11 items-center gap-2.5 rounded-2xl px-3 shrink-0">
            <a href="/" className="flex items-center gap-2" title="HireRadar Home">
              <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
                <Radar className="h-4 w-4" />
              </div>
              <span className="text-sm font-extrabold tracking-tight text-slate-900">
                HireRadar
              </span>
            </a>
            <div className="h-4 w-px bg-slate-200 hidden xl:block" />
            <div className="hidden xl:flex items-baseline gap-1 font-mono-data">
              <span className="text-xs font-bold text-slate-900">{visibleCount}</span>
              <span className="text-[10px] text-slate-500">cos</span>
              <span className="text-slate-300">·</span>
              <span className="text-xs font-bold text-blue-700">{totalOpenings}</span>
              <span className="text-[10px] text-slate-500">roles</span>
            </div>
          </div>

          <GlobalSearchBox
            query={filters.searchQuery}
            globalResults={globalResults}
            isSearchingGlobal={isSearchingGlobal}
            onChange={onSearchChange}
            onSelectGlobalCompany={onSelectGlobalCompany}
          />

          {/* Compact City Selector Dropdown */}
          <div ref={cityMenuRef} className="relative pointer-events-auto shrink-0">
            <button
              id="desktop-city-switcher"
              type="button"
              onClick={() => {
                setIsCityMenuOpen((v) => !v);
                setIsMoreFiltersOpen(false);
              }}
              className="bento-surface flex h-11 items-center gap-1.5 rounded-2xl px-3 text-xs font-bold text-slate-800 hover:bg-white transition-colors cursor-pointer"
            >
              <MapPin className="h-3.5 w-3.5 text-blue-700" />
              <span>{activeCityLabel}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                  isCityMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {isCityMenuOpen && (
              <div className="bento-surface absolute left-0 top-12 z-30 w-44 rounded-2xl p-1.5 shadow-xl">
                {CITY_VIEWPORTS.map((city) => {
                  const isActive = filters.city === city.key;
                  return (
                    <button
                      key={city.key}
                      id={`city-pill-${city.key.toLowerCase()}`}
                      type="button"
                      onClick={() => {
                        onCitySelect(city.key);
                        setIsCityMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <span>{city.label}</span>
                      {isActive && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Inline Core Filter Strip */}
          <div
            role="group"
            aria-label="Primary filters"
            className="bento-surface no-scrollbar pointer-events-auto flex h-11 items-center gap-1 overflow-x-auto rounded-2xl p-1 min-w-0"
          >
            <button
              id="toggle-hiring-only"
              type="button"
              onClick={() => onToggleSignal('hiringOnly')}
              aria-pressed={filters.hiringOnly}
              className={`flex items-center gap-1 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                filters.hiringOnly
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-emerald-800 hover:bg-emerald-50'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Hiring</span>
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
              className={`flex items-center gap-1 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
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
              className={`hidden lg:flex items-center gap-1 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                filters.internship
                  ? 'bg-sky-700 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5" />
              <span>Interns</span>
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
              className={`hidden xl:flex items-center gap-1 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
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
          </div>

          {/* Compact More Filters Popover (Sector, Hackathons, Layoffs, Sync, Reset) */}
          <div ref={moreFiltersRef} className="relative pointer-events-auto shrink-0">
            <button
              id="desktop-more-filters-btn"
              type="button"
              onClick={() => {
                setIsMoreFiltersOpen((v) => !v);
                setIsCityMenuOpen(false);
              }}
              className={`bento-surface flex h-11 items-center gap-1.5 rounded-2xl px-3 text-xs font-semibold transition-colors cursor-pointer ${
                secondaryFilterCount > 0
                  ? 'text-blue-700 ring-1 ring-blue-300'
                  : 'text-slate-700 hover:bg-white hover:text-slate-900'
              }`}
              title="Sector, Hackathons, Layoffs & Sync Status"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Filters</span>
              {secondaryFilterCount > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-700 px-1 text-[10px] font-bold text-white">
                  {secondaryFilterCount}
                </span>
              )}
            </button>

            {isMoreFiltersOpen && (
              <div className="bento-surface absolute right-0 top-12 z-30 w-72 rounded-2xl p-3.5 shadow-xl space-y-3">
                {/* Sector */}
                <div>
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Sector
                  </p>
                  <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200/80 bg-slate-50 p-1">
                    {SECTORS.map((sector) => {
                      const isActive = filters.sector === sector;
                      return (
                        <button
                          key={sector}
                          id={`sector-filter-${sector.toLowerCase()}`}
                          type="button"
                          onClick={() => onSectorChange(sector)}
                          className={`rounded-lg py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                            isActive
                              ? sector === 'IT'
                                ? 'bg-blue-700 text-white shadow-xs'
                                : sector === 'Non-IT'
                                  ? 'bg-emerald-700 text-white shadow-xs'
                                  : 'bg-slate-900 text-white shadow-xs'
                              : 'text-slate-600 hover:bg-white hover:text-slate-900'
                          }`}
                        >
                          {sector}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Signals */}
                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    More Signals
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleSignal('internship')}
                      className={`lg:hidden flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold cursor-pointer ${
                        filters.internship
                          ? 'bg-sky-700 text-white'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <GraduationCap className="h-3.5 w-3.5" />
                        Interns
                      </span>
                      <span className="font-mono-data text-[10px] opacity-80">
                        {signalCounts.internship}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleSignal('savedOnly')}
                      className={`xl:hidden flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold cursor-pointer ${
                        filters.savedOnly
                          ? 'bg-amber-600 text-white'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Bookmark className="h-3.5 w-3.5" />
                        Saved
                      </span>
                      <span className="font-mono-data text-[10px] opacity-80">
                        {signalCounts.savedOnly}
                      </span>
                    </button>

                    <button
                      id="toggle-hackathons"
                      type="button"
                      onClick={() => onToggleSignal('hackathons')}
                      className={`flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold cursor-pointer ${
                        filters.hackathons
                          ? 'bg-amber-600 text-white'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Trophy className="h-3.5 w-3.5" />
                        Hacks
                      </span>
                      <span className="font-mono-data text-[10px] opacity-80">
                        {signalCounts.hackathons}
                      </span>
                    </button>

                    <button
                      id="toggle-global-online"
                      type="button"
                      onClick={() => onToggleSignal('globalOnline')}
                      className={`flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold cursor-pointer ${
                        filters.globalOnline
                          ? 'bg-indigo-700 text-white'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Globe className="h-3.5 w-3.5" />
                        Online
                      </span>
                      <span className="font-mono-data text-[10px] opacity-80">
                        {signalCounts.globalOnline}
                      </span>
                    </button>

                    <button
                      id="toggle-layoff-alerts"
                      type="button"
                      onClick={() => onToggleSignal('layoffAlerts')}
                      className={`col-span-2 flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold cursor-pointer ${
                        filters.layoffAlerts
                          ? 'bg-rose-600 text-white'
                          : 'border border-rose-200 bg-rose-50/50 text-rose-700 hover:bg-rose-50'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Layoff Alerts
                      </span>
                      <span className="font-mono-data text-[10px] opacity-80">
                        {signalCounts.layoffAlerts}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Utilities */}
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <button
                    id="open-audit-modal-btn"
                    type="button"
                    onClick={() => {
                      setIsMoreFiltersOpen(false);
                      onOpenAuditModal();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <Database className="h-3.5 w-3.5 text-slate-400" />
                    <span>Sync Status</span>
                  </button>
                  <a
                    href="/jobs/hyderabad"
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    <Building2 className="h-3.5 w-3.5 text-slate-400" />
                    <span>Directory</span>
                  </a>
                  {hasActiveFilters && (
                    <button
                      id="reset-filters-btn"
                      type="button"
                      onClick={() => {
                        onResetFilters();
                        setIsMoreFiltersOpen(false);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right Zone: Resume Match + Sign In / Account */}
          <div className="pointer-events-auto flex items-center gap-2 ml-auto shrink-0">
            <button
              id="open-resume-match-btn"
              type="button"
              onClick={onOpenResumeMatch}
              className={`flex h-11 items-center gap-1.5 rounded-2xl px-3 text-xs font-bold transition-colors cursor-pointer ${
                resumeSkillCount > 0
                  ? 'bg-blue-700 text-white shadow-xs hover:bg-blue-800'
                  : 'bento-surface text-blue-700 hover:bg-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">
                {resumeSkillCount > 0 ? `Match (${resumeSkillCount})` : 'Resume Match'}
              </span>
              <span className="lg:hidden">{resumeSkillCount > 0 ? resumeSkillCount : 'Match'}</span>
            </button>

            {isAuthenticated ? (
              <div className="bento-surface flex h-11 items-center gap-1 rounded-2xl px-1.5">
                <button
                  id="open-profile-btn"
                  type="button"
                  onClick={onOpenProfileModal}
                  className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
                  title="Profile dashboard, watchlist & job tracker"
                >
                  <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-700 text-white">
                    <UserCircle2 className="h-4 w-4" />
                  </div>
                  <span className="max-w-[84px] truncate hidden lg:inline">
                    {userProfile?.fullName?.split(' ')[0] || 'Profile'}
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
                className="flex h-11 items-center gap-1.5 rounded-2xl px-3.5 text-xs font-bold shadow-lg ring-1 ring-white/20 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5 text-sky-400" />
                <span>Sign In</span>
              </button>
            )}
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
