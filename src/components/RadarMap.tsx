import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { Layers, LocateFixed, Minus, Plus } from 'lucide-react';
import { INITIAL_VIEWPORT } from '../data/cities';
import type { CityViewport, CompanyPin, MapBounds } from '../types/company';

// MapLibre GL v6 requires an explicit worker URL when bundled with Vite
maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');

interface RadarMapProps {
  pins: CompanyPin[];
  selectedCompanyId: string | null;
  activeViewport: CityViewport;
  viewportTrigger: number;
  highlightLayoffs: boolean;
  onSelectPin: (pin: CompanyPin | null) => void;
  onBoundsChange: (bounds: MapBounds) => void;
}

type BasemapKey = 'liberty' | 'voyager' | 'positron';

const BASEMAPS: Array<{ key: BasemapKey; label: string; url: string }> = [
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

function extractBounds(map: maplibregl.Map): MapBounds {
  const b = map.getBounds();
  return {
    minLng: b.getWest(),
    minLat: b.getSouth(),
    maxLng: b.getEast(),
    maxLat: b.getNorth(),
  };
}

export function RadarMap({
  pins,
  selectedCompanyId,
  activeViewport,
  viewportTrigger,
  highlightLayoffs,
  onSelectPin,
  onBoundsChange,
}: RadarMapProps) {
  const [basemap, setBasemap] = useState<BasemapKey>('liberty');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<
    Map<string, { marker: maplibregl.Marker; el: HTMLButtonElement; pin: CompanyPin }>
  >(new Map());

  const onSelectPinRef = useRef(onSelectPin);
  const onBoundsChangeRef = useRef(onBoundsChange);

  useEffect(() => {
    onSelectPinRef.current = onSelectPin;
  }, [onSelectPin]);

  useEffect(() => {
    onBoundsChangeRef.current = onBoundsChange;
  }, [onBoundsChange]);

  // Initialize MapLibre GL map once and subscribe to `moveend`
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: BASEMAPS[0].url,
      center: INITIAL_VIEWPORT.center,
      zoom: INITIAL_VIEWPORT.zoom,
      attributionControl: { compact: true },
    });

    const emitBounds = () => {
      onBoundsChangeRef.current(extractBounds(map));
    };

    map.on('moveend', emitBounds);
    map.on('load', emitBounds);
    map.on('error', (e) => {
      console.error('[MapLibre Error]', e.error ?? e);
    });

    map.on('click', (e) => {
      const target = e.originalEvent.target as HTMLElement | null;
      if (!target?.closest('.hire-pin')) {
        onSelectPinRef.current(null);
      }
    });

    mapRef.current = map;

    // Emit initial viewport bounds right away so pins populate even before tile load completes
    emitBounds();

    return () => {
      map.off('moveend', emitBounds);
      map.off('load', emitBounds);
      markersRef.current.forEach(({ marker }) => marker.remove());
      markersRef.current.clear();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  const handleBasemapChange = (next: BasemapKey) => {
    setBasemap(next);
    const target = BASEMAPS.find((b) => b.key === next);
    if (target && mapRef.current) {
      mapRef.current.setStyle(target.url);
    }
  };

  // Smooth flyTo when city quick-jump pill is clicked
  useEffect(() => {
    const map = mapRef.current;
    if (!map || viewportTrigger === 0) return;

    map.flyTo({
      center: activeViewport.center,
      zoom: activeViewport.zoom,
      duration: 1100,
      essential: true,
    });
  }, [activeViewport, viewportTrigger]);

  // Pan subtly to selected company so it stays clear of the right drawer
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedCompanyId) return;

    const pin = pins.find((p) => p.id === selectedCompanyId);
    if (!pin) return;

    const currentZoom = map.getZoom();
    map.easeTo({
      center: pin.coordinates,
      zoom: Math.max(currentZoom, 12.2),
      padding: { top: 110, bottom: 40, left: 40, right: 420 },
      duration: 650,
    });
  }, [selectedCompanyId, pins]);

  // Sync company markers with viewport pins & selection state
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const visibleIds = new Set(pins.map((p) => p.id));
    markersRef.current.forEach((entry, id) => {
      if (!visibleIds.has(id)) {
        entry.marker.remove();
        markersRef.current.delete(id);
      }
    });

    pins.forEach((pin) => {
      const isSelected = pin.id === selectedCompanyId;
      const hasLayoff = pin.layoffCount > 0;
      const hasHackathon = pin.hackathonCount > 0;

      let entry = markersRef.current.get(pin.id);

      if (!entry) {
        const el = document.createElement('button');
        el.type = 'button';
        el.id = `map-pin-${pin.id}`;
        el.setAttribute('aria-label', `${pin.name} — ${pin.hub}`);
        el.className = 'hire-pin group relative focus:outline-none';

        el.addEventListener('click', (evt) => {
          evt.stopPropagation();
          const current = markersRef.current.get(pin.id);
          if (current) {
            onSelectPinRef.current(current.pin);
          }
        });

        const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat(pin.coordinates)
          .addTo(map);

        entry = { marker, el, pin };
        markersRef.current.set(pin.id, entry);
      } else {
        entry.pin = pin;
        entry.marker.setLngLat(pin.coordinates);
      }

      const { el } = entry;
      el.classList.toggle('is-selected', isSelected);

      const isAlertEmphasized = hasLayoff && (highlightLayoffs || pin.hiringMomentum === 'Caution');

      const bgColor = isAlertEmphasized
        ? '#e11d48'
        : pin.sector === 'IT'
          ? '#1d4ed8'
          : '#047857';

      const ringStyle = isSelected
        ? `0 0 0 3px #ffffff, 0 0 0 5.5px ${bgColor}, 0 12px 24px -4px rgba(15, 23, 42, 0.32)`
        : '0 0 0 2px #ffffff, 0 6px 14px -2px rgba(15, 23, 42, 0.22)';

      el.innerHTML = `
        <div
          style="
            width: ${isSelected ? '38px' : '32px'};
            height: ${isSelected ? '38px' : '32px'};
            background: ${bgColor};
            box-shadow: ${ringStyle};
          "
          class="relative flex items-center justify-center rounded-full text-white font-bold text-[11px] tracking-tight transition-all duration-150"
        >
          <span>${pin.shortCode}</span>
          ${
            hasLayoff
              ? `<span title="Active Layoff Alert" class="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white"></span>`
              : hasHackathon
                ? `<span title="Open Hackathon" class="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-white"></span>`
                : ''
          }
        </div>
        <div
          class="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-full mb-2 whitespace-nowrap rounded-lg bg-slate-900/95 px-2.5 py-1 text-[11px] font-medium text-white shadow-lg transition-opacity duration-150 ${
            isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }"
        >
          <span class="font-semibold">${pin.name}</span>
          <span class="ml-1.5 text-slate-300 font-mono-data">${
            pin.fresherOpenings > 0 ? `${pin.fresherOpenings} roles` : pin.hub
          }</span>
        </div>
      `;
    });
  }, [pins, selectedCompanyId, highlightLayoffs]);

  const handleZoomIn = () => mapRef.current?.zoomIn({ duration: 250 });
  const handleZoomOut = () => mapRef.current?.zoomOut({ duration: 250 });
  const handleRecenter = () => {
    mapRef.current?.flyTo({
      center: activeViewport.center,
      zoom: activeViewport.zoom,
      padding: { top: 0, bottom: 0, left: 0, right: 0 },
      duration: 750,
    });
  };

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        id="hire-radar-map"
        className="h-full w-full"
        aria-label="Interactive Hiring Intelligence Map"
      />

      {/* Bottom-left Bento Legend + Basemap Switcher */}
      <div className="pointer-events-none fixed bottom-4 left-4 z-10 flex flex-wrap items-center gap-2">
        <div className="bento-surface pointer-events-auto hidden sm:flex items-center gap-4 rounded-2xl px-3.5 py-2 text-xs text-slate-600">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-700 ring-2 ring-white shadow-xs" />
            <span className="font-medium text-slate-700">IT Sector</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-700 ring-2 ring-white shadow-xs" />
            <span className="font-medium text-slate-700">Non-IT / Core</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-white shadow-xs" />
            <span className="font-medium text-slate-700">Hackathon</span>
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
              onClick={() => handleBasemapChange(item.key)}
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
      </div>

      {/* Bottom-right Custom Map Controls */}
      <div
        className={`bento-surface fixed bottom-10 z-10 flex flex-col overflow-hidden rounded-xl transition-all duration-300 ${
          selectedCompanyId ? 'right-4 lg:right-[440px]' : 'right-4'
        }`}
      >
        <button
          id="map-zoom-in"
          type="button"
          onClick={handleZoomIn}
          title="Zoom in"
          className="flex h-9 w-9 items-center justify-center text-slate-700 hover:bg-slate-100/90 transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" />
        </button>
        <div className="h-px bg-slate-200/80" />
        <button
          id="map-zoom-out"
          type="button"
          onClick={handleZoomOut}
          title="Zoom out"
          className="flex h-9 w-9 items-center justify-center text-slate-700 hover:bg-slate-100/90 transition-colors cursor-pointer"
        >
          <Minus className="h-4 w-4" />
        </button>
        <div className="h-px bg-slate-200/80" />
        <button
          id="map-recenter"
          type="button"
          onClick={handleRecenter}
          title={`Recenter on ${activeViewport.label}`}
          className="flex h-9 w-9 items-center justify-center text-slate-700 hover:bg-slate-100/90 transition-colors cursor-pointer"
        >
          <LocateFixed className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
