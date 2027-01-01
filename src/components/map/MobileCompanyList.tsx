import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  ChevronRight,
  GraduationCap,
  MapPin,
} from 'lucide-react';
import type { CompanyPin } from '../../types/company';

interface MobileCompanyListProps {
  pins: CompanyPin[];
  cityLabel: string;
  onSelectPin: (pin: CompanyPin) => void;
}

const INITIAL_BATCH = 60;

export function MobileCompanyList({
  pins,
  cityLabel,
  onSelectPin,
}: MobileCompanyListProps) {
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_BATCH);

  const sortedPins = useMemo(() => {
    return [...pins].sort((a, b) => {
      const aTotal = a.fresherRoleCount + a.experiencedCount + a.internshipCount;
      const bTotal = b.fresherRoleCount + b.experiencedCount + b.internshipCount;
      if (bTotal !== aTotal) return bTotal - aTotal;
      return a.name.localeCompare(b.name);
    });
  }, [pins]);

  const displayed = sortedPins.slice(0, visibleLimit);

  return (
    <section
      aria-label="Company list view"
      className="fixed inset-x-0 top-[104px] bottom-0 z-15 flex flex-col bg-slate-50/95 backdrop-blur-sm md:hidden"
    >
      <div className="flex items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 py-2.5">
        <p className="text-xs font-bold text-slate-800">
          {pins.length} {pins.length === 1 ? 'company' : 'companies'} in {cityLabel}
        </p>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Sorted by openings
        </span>
      </div>

      <div className="drawer-scroll flex-1 overflow-y-auto px-3 py-3 pb-24 space-y-2">
        {displayed.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 text-center text-xs text-slate-500">
            No companies match the active filters in this view.
          </div>
        ) : (
          displayed.map((pin) => {
            const totalRoles =
              pin.fresherRoleCount + pin.experiencedCount + pin.internshipCount;
            const isIT = pin.sector === 'IT';
            return (
              <button
                key={pin.id}
                type="button"
                onClick={() => onSelectPin(pin)}
                className="flex w-full items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 text-left shadow-2xs active:scale-[0.99] transition-transform cursor-pointer"
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-mono-data text-xs font-extrabold text-white shadow-xs ${
                    pin.layoffCount > 0
                      ? 'bg-rose-600'
                      : totalRoles > 0
                        ? isIT
                          ? 'bg-blue-700'
                          : 'bg-emerald-700'
                        : 'bg-slate-600'
                  }`}
                >
                  {pin.shortCode}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h3 className="truncate text-sm font-bold text-slate-900">{pin.name}</h3>
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                        isIT
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {pin.sector}
                    </span>
                  </div>

                  <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-slate-500">
                    <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                    <span className="truncate">
                      {pin.hub}, {pin.city}
                    </span>
                  </p>

                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {pin.fresherRoleCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-mono-data text-[10px] font-semibold text-slate-700">
                        <Briefcase className="h-2.5 w-2.5" />
                        {pin.fresherRoleCount} fresher
                      </span>
                    )}
                    {pin.experiencedCount > 0 && (
                      <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 font-mono-data text-[10px] font-semibold text-blue-700">
                        {pin.experiencedCount} exp
                      </span>
                    )}
                    {pin.internshipCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-2 py-0.5 font-mono-data text-[10px] font-semibold text-sky-700">
                        <GraduationCap className="h-2.5 w-2.5" />
                        {pin.internshipCount} intern
                      </span>
                    )}
                    {pin.layoffCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 font-mono-data text-[10px] font-semibold text-rose-700">
                        <AlertTriangle className="h-2.5 w-2.5" />
                        Alert
                      </span>
                    )}
                    {totalRoles === 0 && pin.layoffCount === 0 && (
                      <span className="text-[10px] font-medium text-slate-400">
                        Directory employer · Tap to check careers
                      </span>
                    )}
                  </div>
                </div>

                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            );
          })
        )}

        {sortedPins.length > visibleLimit && (
          <button
            type="button"
            onClick={() => setVisibleLimit((n) => n + 60)}
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Load more ({sortedPins.length - visibleLimit} remaining)
          </button>
        )}
      </div>
    </section>
  );
}
