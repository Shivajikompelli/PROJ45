import {
  AlertTriangle,
  Bookmark,
  Briefcase,
  Building2,
  Database,
  Globe,
  GraduationCap,
  MapPin,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { CITY_VIEWPORTS } from '../../data/cities';
import type { CityKey, FilterState, Sector } from '../../types/company';

export type SignalToggleKey =
  | 'hiringOnly'
  | 'savedOnly'
  | 'fresher'
  | 'internship'
  | 'hackathons'
  | 'globalOnline'
  | 'layoffAlerts';

interface MobileFilterSheetProps {
  isOpen: boolean;
  filters: FilterState;
  visibleCount: number;
  totalOpenings: number;
  hasActiveFilters: boolean;
  signalCounts: {
    hiringOnly: number;
    savedOnly: number;
    fresher: number;
    internship: number;
    hackathons: number;
    globalOnline: number;
    layoffAlerts: number;
  };
  onCitySelect: (city: CityKey) => void;
  onSectorChange: (sector: 'All' | Sector) => void;
  onToggleSignal: (key: SignalToggleKey) => void;
  onResetFilters: () => void;
  onOpenAuditModal: () => void;
  onClose: () => void;
}

const SECTORS: Array<'All' | Sector> = ['All', 'IT', 'Non-IT'];

export function MobileFilterSheet({
  isOpen,
  filters,
  visibleCount,
  totalOpenings,
  hasActiveFilters,
  signalCounts,
  onCitySelect,
  onSectorChange,
  onToggleSignal,
  onResetFilters,
  onOpenAuditModal,
  onClose,
}: MobileFilterSheetProps) {
  if (!isOpen) return null;

  const signalItems: Array<{
    key: SignalToggleKey;
    label: string;
    count: number;
    activeClass: string;
    icon: typeof Sparkles;
  }> = [
    {
      key: 'hiringOnly',
      label: 'Hiring Now',
      count: signalCounts.hiringOnly,
      activeClass: 'bg-emerald-700 text-white border-emerald-700',
      icon: Sparkles,
    },
    {
      key: 'fresher',
      label: 'Fresher',
      count: signalCounts.fresher,
      activeClass: 'bg-slate-900 text-white border-slate-900',
      icon: Briefcase,
    },
    {
      key: 'internship',
      label: 'Internship',
      count: signalCounts.internship,
      activeClass: 'bg-sky-700 text-white border-sky-700',
      icon: GraduationCap,
    },
    {
      key: 'savedOnly',
      label: 'Saved',
      count: signalCounts.savedOnly,
      activeClass: 'bg-amber-600 text-white border-amber-600',
      icon: Bookmark,
    },
    {
      key: 'hackathons',
      label: 'Hackathons',
      count: signalCounts.hackathons,
      activeClass: 'bg-amber-600 text-white border-amber-600',
      icon: Trophy,
    },
    {
      key: 'globalOnline',
      label: 'Global Online',
      count: signalCounts.globalOnline,
      activeClass: 'bg-indigo-700 text-white border-indigo-700',
      icon: Globe,
    },
    {
      key: 'layoffAlerts',
      label: 'Layoff Alerts',
      count: signalCounts.layoffAlerts,
      activeClass: 'bg-rose-600 text-white border-rose-600',
      icon: AlertTriangle,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end bg-slate-900/45 backdrop-blur-xs md:hidden"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Map filters and city hubs"
        className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div className="flex justify-center pt-2.5 pb-1">
          <div className="h-1 w-10 rounded-full bg-slate-300" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-white">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Filters &amp; Hubs</h2>
              <p className="font-mono-data text-[11px] text-slate-500">
                <strong className="text-slate-800">{visibleCount}</strong> companies ·{' '}
                <strong className="text-blue-700">{totalOpenings}</strong> roles in view
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 active:scale-95"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close filters"
              className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {/* City Hub Grid */}
          <section>
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <MapPin className="h-3.5 w-3.5" />
              <span>City Hub</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {CITY_VIEWPORTS.map((city) => {
                const isActive = filters.city === city.key;
                return (
                  <button
                    key={city.key}
                    type="button"
                    onClick={() => {
                      onCitySelect(city.key);
                      onClose();
                    }}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition-all active:scale-95 ${
                      isActive
                        ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {city.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Sector */}
          <section>
            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Sector
            </div>
            <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-100 p-1">
              {SECTORS.map((sector) => {
                const isActive = filters.sector === sector;
                return (
                  <button
                    key={sector}
                    type="button"
                    onClick={() => onSectorChange(sector)}
                    className={`rounded-xl py-2 text-xs font-bold transition-all ${
                      isActive
                        ? sector === 'IT'
                          ? 'bg-blue-700 text-white shadow-xs'
                          : sector === 'Non-IT'
                            ? 'bg-emerald-700 text-white shadow-xs'
                            : 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {sector}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Hiring & Event Signals */}
          <section>
            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Hiring &amp; Event Signals
            </div>
            <div className="grid grid-cols-2 gap-2">
              {signalItems.map((item) => {
                const Icon = item.icon;
                const isActive = filters[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onToggleSignal(item.key)}
                    aria-pressed={isActive}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition-all active:scale-[0.98] ${
                      isActive
                        ? item.activeClass
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span
                      className={`font-mono-data text-[10px] shrink-0 ${
                        isActive ? 'opacity-90' : 'text-slate-400'
                      }`}
                    >
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Tools & Links */}
          <section className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAuditModal();
              }}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-semibold text-slate-700"
            >
              <Database className="h-3.5 w-3.5 text-slate-500" />
              <span>Sync Status</span>
            </button>
            <a
              href="/jobs/hyderabad"
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-semibold text-slate-700"
            >
              <Building2 className="h-3.5 w-3.5 text-slate-500" />
              <span>Job Directory</span>
            </a>
          </section>
        </div>

        {/* Sticky Primary CTA */}
        <div className="border-t border-slate-100 bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onClose}
            style={{ backgroundColor: '#0f172a', color: '#ffffff' }}
            className="w-full rounded-xl py-3 text-xs font-bold shadow-sm active:scale-[0.99]"
          >
            Show {visibleCount} Companies on Map
          </button>
        </div>
      </div>
    </div>
  );
}
