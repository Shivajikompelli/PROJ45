import { useCallback, useEffect, useRef, useState } from 'react';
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
  flyToTarget?: { center: [number, number]; zoom: number; trigger: number } | null;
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

const SOURCE_ID = 'hire-radar-companies';
const CLUSTER_LAYER_ID = 'hire-radar-clusters';
const CLUSTER_COUNT_LAYER_ID = 'hire-radar-cluster-count';
const PIN_LAYER_ID = 'hire-radar-pins';
const PIN_LABEL_LAYER_ID = 'hire-radar-pin-labels';
const PIN_RING_LAYER_ID = 'hire-radar-pin-selected';

function extractBounds(map: maplibregl.Map): MapBounds {
  const b = map.getBounds();
  const west = b.getWest();
  const east = b.getEast();
  const spansFullWorld = east - west >= 359;
  return {
    minLng: spansFullWorld ? -180 : Math.max(-180, west),
    minLat: Math.max(-85, b.getSouth()),
    maxLng: spansFullWorld ? 180 : Math.min(180, east),
    maxLat: Math.min(85, b.getNorth()),
    zoom: map.getZoom(),
  };
}

function buildGeoJson(
  pins: CompanyPin[],
  selectedId: string | null,
  highlightLayoffs: boolean
) {
  return {
    type: 'FeatureCollection' as const,
    features: pins.map((pin) => {
      const hasLayoff = pin.layoffCount > 0;
      const totalOpenings = pin.fresherOpenings + pin.experiencedCount + pin.internshipCount;
      const color =
        hasLayoff && (highlightLayoffs || pin.hiringMomentum === 'Caution')
          ? '#e11d48'
          : totalOpenings === 0
            ? '#475569'
            : pin.sector === 'IT'
              ? '#1d4ed8'
              : '#047857';

      return {
        type: 'Feature' as const,
        geometry: {
          type: 'Point' as const,
          coordinates: pin.coordinates,
        },
        properties: {
          id: pin.id,
          name: pin.name,
          shortCode: pin.shortCode,
          hub: pin.hub,
          sector: pin.sector,
          fresherOpenings: pin.fresherOpenings,
          totalOpenings,
          hasLayoff: hasLayoff ? 1 : 0,
          hasHackathon: pin.hackathonCount > 0 ? 1 : 0,
          isSelected: pin.id === selectedId ? 1 : 0,
          color,
        },
      };
    }),
  };
}

export function RadarMap({
  pins,
  selectedCompanyId,
  activeViewport,
  viewportTrigger,
  flyToTarget,
  highlightLayoffs,
  onSelectPin,
  onBoundsChange,
}: RadarMapProps) {
  const [basemap, setBasemap] = useState<BasemapKey>('liberty');
  const [hoverInfo, setHoverInfo] = useState<{
    x: number;
    y: number;
    name: string;
    subtitle: string;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const pinsRef = useRef<CompanyPin[]>(pins);
  const selectedIdRef = useRef<string | null>(selectedCompanyId);
  const highlightLayoffsRef = useRef<boolean>(highlightLayoffs);
  const onSelectPinRef = useRef(onSelectPin);
  const onBoundsChangeRef = useRef(onBoundsChange);

  useEffect(() => {
    pinsRef.current = pins;
  }, [pins]);

  useEffect(() => {
    selectedIdRef.current = selectedCompanyId;
  }, [selectedCompanyId]);

  useEffect(() => {
    highlightLayoffsRef.current = highlightLayoffs;
  }, [highlightLayoffs]);

  useEffect(() => {
    onSelectPinRef.current = onSelectPin;
  }, [onSelectPin]);

  useEffect(() => {
    onBoundsChangeRef.current = onBoundsChange;
  }, [onBoundsChange]);

  // Attach or refresh WebGL GeoJSON clustered source + layers on current style
  const ensureCompanyLayers = useCallback((map: maplibregl.Map) => {
    const data = buildGeoJson(pinsRef.current, selectedIdRef.current, highlightLayoffsRef.current);

    if (map.getSource(SOURCE_ID)) {
      const src = map.getSource(SOURCE_ID) as maplibregl.GeoJSONSource;
      src.setData(data);
      return;
    }

    map.addSource(SOURCE_ID, {
      type: 'geojson',
      data,
      cluster: true,
      clusterMaxZoom: 14,
      clusterRadius: 46,
    });

    // 1. Cluster bubbles
    map.addLayer({
      id: CLUSTER_LAYER_ID,
      type: 'circle',
      source: SOURCE_ID,
      filter: ['has', 'point_count'],
      paint: {
        'circle-color': [
          'step',
          ['get', 'point_count'],
          '#1e293b',
          10,
          '#1d4ed8',
          40,
          '#0f172a',
        ],
        'circle-radius': ['step', ['get', 'point_count'], 18, 10, 22, 40, 26],
        'circle-stroke-width': 2.5,
        'circle-stroke-color': '#ffffff',
        'circle-opacity': 0.95,
      },
    });

    // 2. Cluster count labels
    map.addLayer({
      id: CLUSTER_COUNT_LAYER_ID,
      type: 'symbol',
      source: SOURCE_ID,
      filter: ['has', 'point_count'],
      layout: {
        'text-field': ['get', 'point_count_abbreviated'],
        'text-size': 12,
        'text-allow-overlap': true,
      },
      paint: {
        'text-color': '#ffffff',
      },
    });

    // 3. Selected pin outer halo
    map.addLayer({
      id: PIN_RING_LAYER_ID,
      type: 'circle',
      source: SOURCE_ID,
      filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'isSelected'], 1]],
      paint: {
        'circle-radius': 21,
        'circle-color': ['get', 'color'],
        'circle-opacity': 0.22,
        'circle-stroke-width': 2.5,
        'circle-stroke-color': ['get', 'color'],
      },
    });

    // 4. Individual unclustered company pins
    map.addLayer({
      id: PIN_LAYER_ID,
      type: 'circle',
      source: SOURCE_ID,
      filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-color': ['get', 'color'],
        'circle-radius': ['case', ['==', ['get', 'isSelected'], 1], 16, 14],
        'circle-stroke-width': 2.2,
        'circle-stroke-color': '#ffffff',
      },
    });

    // 5. Company 2-letter monogram labels inside pins
    map.addLayer({
      id: PIN_LABEL_LAYER_ID,
      type: 'symbol',
      source: SOURCE_ID,
      filter: ['!', ['has', 'point_count']],
      layout: {
        'text-field': ['get', 'shortCode'],
        'text-size': 10,
        'text-allow-overlap': true,
        'text-ignore-placement': true,
      },
      paint: {
        'text-color': '#ffffff',
      },
    });
  }, []);

  // Initialize MapLibre GL map once and subscribe to style.load, moveend, click, hover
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

    map.on('style.load', () => {
      ensureCompanyLayers(map);
    });

    map.on('load', () => {
      ensureCompanyLayers(map);
      emitBounds();
    });

    map.on('moveend', emitBounds);

    map.on('error', (e) => {
      console.error('[MapLibre Error]', e.error ?? e);
    });

    // Click cluster -> smoothly zoom in to expand
    map.on('click', CLUSTER_LAYER_ID, async (e) => {
      const features = map.queryRenderedFeatures(e.point, { layers: [CLUSTER_LAYER_ID] });
      const cluster = features[0];
      if (!cluster) return;

      const clusterId = cluster.properties?.cluster_id as number | undefined;
      const source = map.getSource(SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (clusterId === undefined || !source) return;

      try {
        const zoom = await source.getClusterExpansionZoom(clusterId);
        const coords = (cluster.geometry as { coordinates: [number, number] }).coordinates;
        map.easeTo({ center: coords, zoom: Math.min(zoom + 0.6, 16), duration: 550 });
      } catch {
        const coords = (cluster.geometry as { coordinates: [number, number] }).coordinates;
        map.easeTo({ center: coords, zoom: map.getZoom() + 2, duration: 550 });
      }
    });

    // Click individual pin -> open Company Intelligence Drawer
    map.on('click', PIN_LAYER_ID, (e) => {
      const feature = e.features?.[0];
      const id = feature?.properties?.id as string | undefined;
      if (!id) return;
      const pin = pinsRef.current.find((p) => p.id === id) ?? null;
      onSelectPinRef.current(pin);
    });

    // Click empty map area -> close drawer
    map.on('click', (e) => {
      const hits = map.queryRenderedFeatures(e.point, {
        layers: [CLUSTER_LAYER_ID, PIN_LAYER_ID].filter((id) => Boolean(map.getLayer(id))),
      });
      if (hits.length === 0) {
        onSelectPinRef.current(null);
      }
    });

    // Hover interactions for pins and clusters
    map.on('mousemove', PIN_LAYER_ID, (e) => {
      map.getCanvas().style.cursor = 'pointer';
      const f = e.features?.[0];
      if (!f?.properties) return;
      const openings = Number(f.properties.totalOpenings ?? f.properties.fresherOpenings ?? 0);
      setHoverInfo({
        x: e.point.x,
        y: e.point.y,
        name: String(f.properties.name || ''),
        subtitle: openings > 0 ? `${openings} roles` : String(f.properties.hub || ''),
      });
    });

    map.on('mouseleave', PIN_LAYER_ID, () => {
      map.getCanvas().style.cursor = '';
      setHoverInfo(null);
    });

    map.on('mouseenter', CLUSTER_LAYER_ID, () => {
      map.getCanvas().style.cursor = 'pointer';
    });

    map.on('mouseleave', CLUSTER_LAYER_ID, () => {
      map.getCanvas().style.cursor = '';
    });

    mapRef.current = map;
    emitBounds();

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [ensureCompanyLayers]);

  // Update GeoJSON data whenever pins, selection, or layoff highlight changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    ensureCompanyLayers(map);
  }, [pins, selectedCompanyId, highlightLayoffs, ensureCompanyLayers]);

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
      zoom: Math.max(currentZoom, 12.6),
      padding: { top: 110, bottom: 40, left: 40, right: 420 },
      duration: 600,
    });
  }, [selectedCompanyId, pins]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToTarget) return;
    map.flyTo({
      center: flyToTarget.center,
      zoom: flyToTarget.zoom,
      padding: { top: 110, bottom: 40, left: 40, right: 420 },
      duration: 950,
    });
  }, [flyToTarget]);

  const handleBasemapChange = (next: BasemapKey) => {
    setBasemap(next);
    const target = BASEMAPS.find((b) => b.key === next);
    if (target && mapRef.current) {
      mapRef.current.setStyle(target.url);
    }
  };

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

      {/* Lightweight Floating Hover Tooltip */}
      {hoverInfo && (
        <div
          style={{
            left: `${hoverInfo.x}px`,
            top: `${Math.max(hoverInfo.y - 18, 12)}px`,
          }}
          className="pointer-events-none fixed z-20 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-slate-900/95 px-2.5 py-1 text-[11px] font-medium text-white shadow-lg"
        >
          <span className="font-semibold">{hoverInfo.name}</span>
          <span className="ml-1.5 text-slate-300 font-mono-data">{hoverInfo.subtitle}</span>
        </div>
      )}

      {/* Bottom-left Bento Legend + Basemap Switcher */}
      <div className="pointer-events-none fixed bottom-4 left-4 z-10 flex flex-wrap items-center gap-2">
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

        <div className="bento-surface pointer-events-auto hidden md:flex items-center gap-2.5 rounded-2xl px-3 py-1.5 text-[11px] font-semibold text-slate-500">
          <a href="/jobs/hyderabad" className="hover:text-slate-900 transition-colors">
            Directory
          </a>
          <span className="text-slate-300">·</span>
          <a href="/privacy" className="hover:text-slate-900 transition-colors">
            Privacy
          </a>
          <span className="text-slate-300">·</span>
          <a href="/terms" className="hover:text-slate-900 transition-colors">
            Terms
          </a>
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
