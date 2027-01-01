import { Layers } from 'lucide-react';

export type BasemapKey = 'liberty' | 'voyager' | 'positron';

export const BASEMAPS: Array<{ key: BasemapKey; label: string; url: string }> = [
  {
    key: 'liberty',
    label: 'Streets',
    url: 'https://tiles.openfreemap.org/styles/liberty',
  },
  {
    key: 'voyager',
    label: 'Voyager',
    url: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json',
  },
  {
    key: 'positron',
    label: 'Light',
    url: 'https://tiles.openfreemap.org/styles/positron',
  },
];

interface MapLegendBarProps {
  basemap: BasemapKey;
  onBasemapChange: (next: BasemapKey) => void;
  onOpenUnconfirmed?: () => void;
}

export function MapLegendBar({
  basemap,
  onBasemapChange,
  onOpenUnconfirmed,
}: MapLegendBarProps) {
  return (
    <div className="pointer-events-none fixed bottom-3 left-3 sm:bottom-4 sm:left-4 z-10 flex flex-wrap items-center gap-2">
      <div className="bento-surface pointer-events-auto hidden sm:flex items-center gap-4 rounded-2xl px-3.5 py-2 text-xs text-slate-600">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-blue-700 ring-2 ring-white shadow-xs" />
          <span className="font-medium text-slate-700">IT Hiring</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-700 ring-2 ring-white shadow-xs" />
          <span className="font-medium text-slate-700">Non-IT Hiring</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-600 ring-2 ring-white shadow-xs" />
          <span className="font-medium text-slate-700">Directory</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-600 ring-2 ring-white shadow-xs" />
          <span className="font-medium text-slate-700">Layoff Alert</span>
        </div>
      </div>

      <div
        role="group"
        aria-label="Map style switcher"
        className="bento-surface pointer-events-auto flex items-center gap-1 rounded-2xl p-1 text-xs"
      >
        <Layers className="ml-2 mr-0.5 h-3.5 w-3.5 text-slate-400" />
        {BASEMAPS.map((item) => (
          <button
            key={item.key}
            id={`basemap-${item.key}`}
            type="button"
            onClick={() => onBasemapChange(item.key)}
            className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
              basemap === item.key
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="bento-surface pointer-events-auto flex items-center gap-2.5 rounded-2xl px-3 py-1.5 text-[11px] font-semibold text-slate-500">
        {onOpenUnconfirmed && (
          <>
            <button
              type="button"
              onClick={onOpenUnconfirmed}
              className="text-amber-700 hover:text-amber-900 transition-colors cursor-pointer"
              title="Jobs whose posting does not clearly confirm a city location"
            >
              Location unconfirmed
            </button>
            <span className="hidden md:inline text-slate-300">·</span>
          </>
        )}
        <a href="/jobs/hyderabad" className="hidden md:inline hover:text-slate-900 transition-colors">
          Directory
        </a>
        <span className="hidden md:inline text-slate-300">·</span>
        <a href="/privacy" className="hidden md:inline hover:text-slate-900 transition-colors">
          Privacy
        </a>
        <span className="hidden md:inline text-slate-300">·</span>
        <a href="/terms" className="hidden md:inline hover:text-slate-900 transition-colors">
          Terms
        </a>
      </div>
    </div>
  );
}
