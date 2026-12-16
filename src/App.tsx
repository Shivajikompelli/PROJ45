import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { CompanyDrawer } from './components/CompanyDrawer';
import { HackathonsPanel } from './components/HackathonsPanel';
import { PipelineAuditModal } from './components/PipelineAuditModal';
import { RadarMap } from './components/RadarMap';
import { TopFilterBar } from './components/TopFilterBar';
import { CITY_VIEWPORTS, INITIAL_VIEWPORT } from './data/cities';
import { cacheGlobalCompany, companyRecordToPin, searchGlobalCompanies } from './lib/globalDirectory';
import {
  createDebouncedBoundsFetcher,
  fetchActiveTechEvents,
  fetchCompaniesInBounds,
  fetchCompanyDetails,
  MOVEEND_DEBOUNCE_MS,
  type RadarQueryFilters,
} from './lib/radarApi';
import {
  loadSavedCompanies,
  persistSavedCompanies,
  toSavedEntry,
  type SavedCompanyEntry,
} from './lib/savedCompanies';
import type {
  CityKey,
  CompanyPin,
  CompanyRecord,
  FilterState,
  HackathonEvent,
  MapBounds,
  Sector,
} from './types/company';

const DEFAULT_FILTERS: FilterState = {
  city: 'Hyderabad',
  sector: 'All',
  hiringOnly: false,
  savedOnly: false,
  fresher: false,
  internship: false,
  hackathons: false,
  globalOnline: false,
  layoffAlerts: false,
  searchQuery: '',
};

export function App() {
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [viewportTrigger, setViewportTrigger] = useState(0);
  const [hasBounds, setHasBounds] = useState(false);
  const [pins, setPins] = useState<CompanyPin[]>([]);
  const [savedCompanies, setSavedCompanies] = useState<Record<string, SavedCompanyEntry>>(() =>
    loadSavedCompanies()
  );
  const [globalLookupMap, setGlobalLookupMap] = useState<Record<string, CompanyRecord>>({});
  const [globalResults, setGlobalResults] = useState<CompanyRecord[]>([]);
  const [isSearchingGlobal, setIsSearchingGlobal] = useState(false);
  const [flyToTarget, setFlyToTarget] = useState<{
    center: [number, number];
    zoom: number;
    trigger: number;
  } | null>(null);
  const [techEvents, setTechEvents] = useState<HackathonEvent[]>([]);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [selectedCompany, setSelectedCompany] = useState<CompanyRecord | null>(null);
  const [isLoadingCompany, setIsLoadingCompany] = useState(false);
  const [isAuditOpen, setIsAuditOpen] = useState(false);

  const mapBoundsRef = useRef<MapBounds | null>(null);
  const boundsFetcherRef = useRef(createDebouncedBoundsFetcher(MOVEEND_DEBOUNCE_MS));
  const detailRequestSeqRef = useRef(0);

  const activeViewport = useMemo(
    () => CITY_VIEWPORTS.find((v) => v.key === filters.city) ?? INITIAL_VIEWPORT,
    [filters.city]
  );

  const queryFilters = useMemo<RadarQueryFilters>(
    () => ({
      sector: filters.sector,
      fresher: filters.fresher,
      internship: filters.internship,
      hackathons: filters.hackathons,
      layoffAlerts: filters.layoffAlerts,
      searchQuery: filters.searchQuery,
    }),
    [
      filters.sector,
      filters.fresher,
      filters.internship,
      filters.hackathons,
      filters.layoffAlerts,
      filters.searchQuery,
    ]
  );

  const queryFiltersRef = useRef(queryFilters);
  useEffect(() => {
    queryFiltersRef.current = queryFilters;
  }, [queryFilters]);

  // Cleanup debounced bounds fetcher on unmount
  useEffect(() => {
    const fetcher = boundsFetcherRef.current;
    return () => fetcher.cancel();
  }, []);

  // Debounced live global company search (Wikidata + OSM Nominatim) for ANY company in the world
  useEffect(() => {
    const q = filters.searchQuery.trim();
    if (q.length < 2) {
      setGlobalResults([]);
      setIsSearchingGlobal(false);
      return;
    }
    let cancelled = false;
    setIsSearchingGlobal(true);
    const timer = window.setTimeout(() => {
      searchGlobalCompanies(q).then((res) => {
        if (!cancelled) {
          setGlobalResults(res);
          setIsSearchingGlobal(false);
        }
      });
    }, 380);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [filters.searchQuery]);

  // Merge DB/viewport pins with any live-discovered global company pins + saved watchlist pins
  const combinedPins = useMemo(() => {
    const existingIds = new Set(pins.map((p) => p.id));
    const extras: CompanyPin[] = [];
    for (const c of Object.values(globalLookupMap)) {
      if (!existingIds.has(c.id)) {
        existingIds.add(c.id);
        extras.push(companyRecordToPin(c));
      }
    }
    if (filters.savedOnly) {
      for (const s of Object.values(savedCompanies)) {
        if (!existingIds.has(s.id)) {
          existingIds.add(s.id);
          extras.push({
            id: s.id,
            name: s.name,
            shortCode: s.shortCode,
            sector: s.sector,
            industry: s.industry,
            city: s.city,
            hub: s.hub,
            hiringMomentum: 'Selective',
            coordinates: s.coordinates,
            fresherOpenings: 0,
            fresherRoleCount: 0,
            experiencedCount: 0,
            internshipCount: 0,
            hackathonCount: 0,
            layoffCount: 0,
          });
        }
      }
    }
    return extras.length > 0 ? [...pins, ...extras] : pins;
  }, [pins, globalLookupMap, savedCompanies, filters.savedOnly]);

  // Apply client-side Hiring Now & Saved Watchlist filters
  const visiblePins = useMemo(() => {
    let list = combinedPins;
    if (filters.hiringOnly) {
      list = list.filter((p) => p.fresherOpenings + p.experiencedCount + p.internshipCount > 0);
    }
    if (filters.savedOnly) {
      list = list.filter((p) => Boolean(savedCompanies[p.id]));
    }
    return list;
  }, [combinedPins, filters.hiringOnly, filters.savedOnly, savedCompanies]);

  const handleToggleSaveCompany = useCallback((company: CompanyRecord) => {
    setSavedCompanies((prev) => {
      const next = { ...prev };
      if (next[company.id]) {
        delete next[company.id];
      } else {
        next[company.id] = toSavedEntry(company);
      }
      persistSavedCompanies(next);
      return next;
    });
  }, []);

  // Debounced (300ms) query on MapLibre `moveend` events
  const handleBoundsChange = useCallback((bounds: MapBounds) => {
    mapBoundsRef.current = bounds;
    boundsFetcherRef.current.schedule(bounds, queryFiltersRef.current, (result) => {
      setPins(result.pins);
      setHasBounds(true);
    });
  }, []);

  // Re-query immediately whenever filters change for the current map viewport
  useEffect(() => {
    const currentBounds = mapBoundsRef.current;
    if (!currentBounds) return;
    let cancelled = false;

    fetchCompaniesInBounds(currentBounds, queryFilters).then((result) => {
      if (!cancelled) {
        setPins(result.pins);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [queryFilters]);

  // Fetch full company intakes, events, and layoff records when a pin is clicked
  const handleSelectPin = useCallback(
    async (pin: CompanyPin | null) => {
      if (!pin) {
        detailRequestSeqRef.current += 1;
        setSelectedPinId(null);
        setSelectedCompany(null);
        setIsLoadingCompany(false);
        return;
      }

      // If this pin came from Live Global Search, open it immediately
      const globalRecord = globalLookupMap[pin.id];
      if (globalRecord) {
        setSelectedPinId(pin.id);
        setSelectedCompany(globalRecord);
        setIsLoadingCompany(false);
        return;
      }

      const reqSeq = ++detailRequestSeqRef.current;
      setSelectedPinId(pin.id);
      setIsLoadingCompany(true);

      try {
        const result = await fetchCompanyDetails(pin.id, pin.coordinates);
        if (detailRequestSeqRef.current === reqSeq) {
          setSelectedCompany(result.company);
        }
      } finally {
        if (detailRequestSeqRef.current === reqSeq) {
          setIsLoadingCompany(false);
        }
      }
    },
    [globalLookupMap]
  );

  // Selecting a company from Global Directory dropdown flies the map there, opens its drawer,
  // and permanently caches it into Supabase via cache_global_company RPC
  const handleSelectGlobalCompany = useCallback((company: CompanyRecord) => {
    setGlobalLookupMap((prev) => ({ ...prev, [company.id]: company }));
    setSelectedPinId(company.id);
    setSelectedCompany(company);
    setIsLoadingCompany(false);
    setFlyToTarget((prev) => ({
      center: company.coordinates,
      zoom: 12.2,
      trigger: (prev?.trigger ?? 0) + 1,
    }));

    cacheGlobalCompany(company).then((saved) => {
      if (saved) {
        setSelectedCompany((cur) =>
          cur && cur.id === company.id ? { ...cur, directorySource: 'crowd_cached' } : cur
        );
      }
    });
  }, []);

  // Fetch active global & city tech_events once on mount
  useEffect(() => {
    let cancelled = false;
    fetchActiveTechEvents().then((evs) => {
      if (!cancelled) setTechEvents(evs);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Live signal counts & total openings derived directly from current viewport pins & live events
  const signalCounts = useMemo(
    () => ({
      hiringOnly: combinedPins.filter(
        (p) => p.fresherOpenings + p.experiencedCount + p.internshipCount > 0
      ).length,
      savedOnly: Object.keys(savedCompanies).length,
      fresher: visiblePins.filter((p) => p.fresherRoleCount > 0).length,
      internship: visiblePins.filter((p) => p.internshipCount > 0).length,
      hackathons:
        techEvents.length > 0
          ? techEvents.length
          : visiblePins.filter((p) => p.hackathonCount > 0).length,
      globalOnline: techEvents.filter((e) => e.isOnline || e.format === 'Virtual').length,
      layoffAlerts: visiblePins.filter((p) => p.layoffCount > 0).length,
    }),
    [combinedPins, visiblePins, savedCompanies, techEvents]
  );

  const totalOpenings = useMemo(
    () => visiblePins.reduce((sum, p) => sum + p.fresherOpenings + p.experiencedCount + p.internshipCount, 0),
    [visiblePins]
  );

  const handleCitySelect = useCallback((city: CityKey) => {
    setFilters((prev) => ({ ...prev, city }));
    setViewportTrigger((n) => n + 1);
  }, []);

  const handleSectorChange = useCallback((sector: 'All' | Sector) => {
    setFilters((prev) => ({ ...prev, sector }));
  }, []);

  const handleToggleSignal = useCallback(
    (
      key:
        | 'hiringOnly'
        | 'savedOnly'
        | 'fresher'
        | 'internship'
        | 'hackathons'
        | 'globalOnline'
        | 'layoffAlerts'
    ) => {
      setFilters((prev) => ({ ...prev, [key]: !prev[key] }));
    },
    []
  );

  const handleSearchChange = useCallback((searchQuery: string) => {
    setFilters((prev) => ({ ...prev, searchQuery }));
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters((prev) => ({
      ...DEFAULT_FILTERS,
      city: prev.city,
    }));
  }, []);

  // Determine preferred initial tab in drawer based on active signal toggle
  const preferredTab = useMemo(() => {
    if (filters.layoffAlerts) return 'layoffs' as const;
    if (filters.hackathons) return 'hackathons' as const;
    if (filters.internship && !filters.fresher) return 'internships' as const;
    return undefined;
  }, [filters.layoffAlerts, filters.hackathons, filters.internship, filters.fresher]);

  const showHackathonsPanel = !selectedPinId && (filters.hackathons || filters.globalOnline);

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
    <main className="relative h-screen w-screen overflow-hidden bg-slate-100">
      <RadarMap
        pins={visiblePins}
        selectedCompanyId={selectedPinId}
        activeViewport={activeViewport}
        viewportTrigger={viewportTrigger}
        flyToTarget={flyToTarget}
        highlightLayoffs={filters.layoffAlerts}
        onSelectPin={handleSelectPin}
        onBoundsChange={handleBoundsChange}
      />

      <TopFilterBar
        filters={filters}
        visibleCount={visiblePins.length}
        totalOpenings={totalOpenings}
        isDrawerOpen={Boolean(selectedPinId) || showHackathonsPanel}
        signalCounts={signalCounts}
        globalResults={globalResults}
        isSearchingGlobal={isSearchingGlobal}
        onCitySelect={handleCitySelect}
        onSectorChange={handleSectorChange}
        onToggleSignal={handleToggleSignal}
        onSearchChange={handleSearchChange}
        onSelectGlobalCompany={handleSelectGlobalCompany}
        onResetFilters={handleResetFilters}
        onOpenAuditModal={() => setIsAuditOpen(true)}
      />

      {hasBounds && visiblePins.length === 0 && hasActiveFilters && !showHackathonsPanel && (
        <div className="bento-surface fixed left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 flex items-center gap-3 rounded-2xl px-4 py-3 text-xs font-medium text-slate-700">
          <span>No companies match the active filters in this map view.</span>
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>
      )}

      <CompanyDrawer
        company={selectedCompany}
        isLoading={isLoadingCompany}
        preferredTab={preferredTab}
        isSaved={Boolean(selectedCompany && savedCompanies[selectedCompany.id])}
        onToggleSave={handleToggleSaveCompany}
        onClose={() => handleSelectPin(null)}
      />

      {showHackathonsPanel && (
        <HackathonsPanel
          events={techEvents}
          globalOnlineOnly={filters.globalOnline}
          cityLabel={activeViewport.label}
          onToggleGlobalOnline={() => handleToggleSignal('globalOnline')}
          onClose={() =>
            setFilters((prev) => ({ ...prev, hackathons: false, globalOnline: false }))
          }
        />
      )}

      <PipelineAuditModal isOpen={isAuditOpen} onClose={() => setIsAuditOpen(false)} />
    </main>
  );
}

export default App;
