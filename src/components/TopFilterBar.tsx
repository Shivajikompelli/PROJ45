import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Briefcase,
  Database,
  Globe,
  GraduationCap,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Radar,
  RotateCcw,
  Search,
  Sparkles,
  Trophy,
  UserCircle2,
  X,
} from 'lucide-react';
import { CITY_VIEWPORTS } from '../data/cities';
import type { UserProfile } from '../lib/authService';
import type { CityKey, CompanyRecord, FilterState, Sector } from '../types/company';

type SignalToggleKey =
  | 'hiringOnly'
  | 'savedOnly'
  | 'fresher'
  | 'internship'
  | 'hackathons'
  | 'globalOnline'
  | 'layoffAlerts';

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
  onCitySelect: (city: CityKey) => void;
  onSectorChange: (sector: 'All' | Sector) => void;
  onToggleSignal: (key: SignalToggleKey) => void;
  onSearchChange: (value: string) => void;
  onSelectGlobalCompany: (company: CompanyRecord) => void;
  onResetFilters: () => void;
  onOpenAuditModal: () => void;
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
  onCitySelect,
  onSectorChange,
  onToggleSignal,
  onSearchChange,
  onSelectGlobalCompany,
  onResetFilters,
  onOpenAuditModal,
  onOpenAuthModal,
  onOpenProfileModal,
  onSignOut,
}: TopFilterBarProps) {
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const showGlobalDropdown =
    isSearchFocused &&
    filters.searchQuery.trim().length >= 2 &&
    (isSearchingGlobal || globalResults.length > 0);

  const hasActiveFilters =
    filters.sector !== 'All' ||
    filters.hiringOnly ||
    filters.savedOnly ||
    filters.fresher ||
    filters.internship ||
    filters.hackathons ||
    filters.globalOnline ||
    filters.layoffAlerts ||
    filters.searchQuery.trim().length > 0;

  return (
    <header
      className={`pointer-events-none fixed top-3.5 left-3.5 right-3.5 z-20 flex flex-col gap-2 transition-all duration-300 ${
        isDrawerOpen ? 'lg:pr-[432px]' : ''
      }`}
    >
      {/* Row 1: Brand + Search + City Quick-Jump Bento Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Brand & Live Count Cell */}
        <div className="bento-surface pointer-events-auto flex items-center gap-3 rounded-2xl px-3.5 py-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
              <Radar className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-tight text-slate-900 leading-none">
                HireRadar
              </h1>
              <p className="mt-0.5 text-[11px] font-medium text-slate-500 leading-none">
                Global Hiring Map
              </p>
            </div>
          </div>

          <div className="h-6 w-px bg-slate-200" />

          <div className="flex items-baseline gap-1.5 font-mono-data">
            <span className="text-sm font-semibold text-slate-900">{visibleCount}</span>
            <span className="text-[11px] text-slate-500">cos</span>
            <span className="text-slate-300">·</span>
            <span className="text-sm font-semibold text-blue-700">{totalOpenings}</span>
            <span className="text-[11px] text-slate-500">roles</span>
          </div>
        </div>

        {/* City Quick-Jump Pills Cell */}
        <nav
          aria-label="City quick-jump navigation"
          className="bento-surface no-scrollbar pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl p-1.5"
        >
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

        {/* Search Input Cell + Live Worldwide Company Lookup */}
        <div
          ref={searchBoxRef}
          className="bento-surface pointer-events-auto relative flex items-center rounded-2xl px-3 py-1.5 w-60 lg:w-64"
        >
          <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          <input
            id="company-search-input"
            type="text"
            value={filters.searchQuery}
            onFocus={() => setIsSearchFocused(true)}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setIsSearchFocused(true);
            }}
            placeholder="Search any company worldwide..."
            className="w-full bg-transparent px-2 py-1 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none"
          />
          {isSearchingGlobal && (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600 shrink-0 mr-1" />
          )}
          {filters.searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {showGlobalDropdown && (
            <div className="bento-surface absolute left-0 top-full mt-2 w-80 max-w-[90vw] overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-xl z-40">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-3 py-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <Globe className="h-3 w-3 text-indigo-600" />
                  Global Company Directory (World)
                </span>
                {isSearchingGlobal && (
                  <span className="text-[10px] font-medium text-indigo-600">Searching...</span>
                )}
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                {globalResults.map((company) => (
                  <button
                    key={company.id}
                    type="button"
                    onClick={() => {
                      onSelectGlobalCompany(company);
                      setIsSearchFocused(false);
                    }}
                    className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-[11px] font-bold text-white">
                      {company.shortCode}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold text-slate-900">
                          {company.name}
                        </span>
                        <span className="inline-flex items-center gap-0.5 shrink-0 text-[10px] font-medium text-slate-400">
                          <MapPin className="h-2.5 w-2.5" />
                          {company.city}
                        </span>
                      </div>
                      <p className="truncate text-[11px] text-slate-500">{company.tagline}</p>
                      {company.websiteUrl && (
                        <p className="truncate text-[10px] font-medium text-blue-600 mt-0.5">
                          {company.websiteUrl.replace(/^https?:\/\//, '')}
                        </p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Auth / Profile Cell */}
        {isAuthenticated ? (
          <div className="bento-surface pointer-events-auto flex items-center gap-1 rounded-2xl p-1">
            <button
              id="open-profile-btn"
              type="button"
              onClick={onOpenProfileModal}
              className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              title="Edit your career profile & recruiter preferences"
            >
              <UserCircle2 className="h-4 w-4 text-blue-700" />
              <span className="max-w-[96px] truncate">
                {userProfile?.fullName?.split(' ')[0] || 'Profile'}
              </span>
            </button>
            <button
              id="sign-out-btn"
              type="button"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            id="open-auth-btn"
            type="button"
            onClick={onOpenAuthModal}
            className="pointer-events-auto flex items-center gap-1.5 rounded-2xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-md ring-1 ring-slate-900/10 hover:bg-blue-700 transition-colors cursor-pointer"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>Sign In</span>
          </button>
        )}
      </div>

      {/* Row 2: Sector Segmented Control + Intelligence Toggles */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Sector Filter Cell */}
        <div
          role="group"
          aria-label="Sector filter"
          className="bento-surface pointer-events-auto flex items-center gap-1 rounded-2xl p-1"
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

        {/* Signal Toggle Pills Cell */}
        <div
          role="group"
          aria-label="Hiring signal toggles"
          className="bento-surface no-scrollbar pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-2xl p-1"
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
                filters.hiringOnly ? 'text-emerald-100' : 'text-emerald-500'
              }`}
            >
              {signalCounts.hiringOnly}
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
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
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

          <button
            id="toggle-fresher"
            type="button"
            onClick={() => onToggleSignal('fresher')}
            aria-pressed={filters.fresher}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
              filters.fresher
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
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
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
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
            id="toggle-hackathons"
            type="button"
            onClick={() => onToggleSignal('hackathons')}
            aria-pressed={filters.hackathons}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
              filters.hackathons
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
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
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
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
            <span>Layoff Alerts</span>
            <span
              className={`font-mono-data text-[10px] ${
                filters.layoffAlerts ? 'text-rose-100' : 'text-rose-400'
              }`}
            >
              {signalCounts.layoffAlerts}
            </span>
          </button>
        </div>

        {/* Subtle Data & Sync Status Trigger */}
        <button
          id="open-audit-modal-btn"
          type="button"
          onClick={onOpenAuditModal}
          className="bento-surface pointer-events-auto flex items-center gap-1.5 rounded-2xl px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <Database className="h-3.5 w-3.5 text-slate-400" />
          <span>Data &amp; Sync Status</span>
        </button>

        {/* Reset Filters Button */}
        {hasActiveFilters && (
          <button
            id="reset-filters-btn"
            type="button"
            onClick={onResetFilters}
            className="bento-surface pointer-events-auto flex items-center gap-1.5 rounded-2xl px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        )}
      </div>
    </header>
  );
}
