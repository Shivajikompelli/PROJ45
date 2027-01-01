import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { List, Map as MapIcon, RotateCcw } from 'lucide-react';
import { MobileCompanyList } from './components/map/MobileCompanyList';
import { TopFilterBar } from './components/map/TopFilterBar';
import { CITY_VIEWPORTS, INITIAL_VIEWPORT } from './data/cities';
import { useAuthProfile } from './hooks/useAuthProfile';
import { useGlobalSearch } from './hooks/useGlobalSearch';

const RadarMap = lazy(() =>
  import('./components/map/RadarMap').then((m) => ({ default: m.RadarMap }))
);
const CompanyDrawer = lazy(() =>
  import('./components/company/CompanyDrawer').then((m) => ({ default: m.CompanyDrawer }))
);
const HackathonsPanel = lazy(() =>
  import('./components/events/HackathonsPanel').then((m) => ({ default: m.HackathonsPanel }))
);
const PipelineAuditModal = lazy(() =>
  import('./components/monetization/PipelineAuditModal').then((m) => ({
    default: m.PipelineAuditModal,
  }))
);
const AuthModal = lazy(() =>
  import('./components/auth/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const OnboardingModal = lazy(() =>
  import('./components/auth/OnboardingModal').then((m) => ({ default: m.OnboardingModal }))
);
const ProfileDashboardModal = lazy(() =>
  import('./components/auth/ProfileDashboardModal').then((m) => ({
    default: m.ProfileDashboardModal,
  }))
);
const ResumeMatchModal = lazy(() =>
  import('./components/auth/ResumeMatchModal').then((m) => ({
    default: m.ResumeMatchModal,
  }))
);
const UnconfirmedJobsModal = lazy(() =>
  import('./components/company/UnconfirmedJobsModal').then((m) => ({
    default: m.UnconfirmedJobsModal,
  }))
);
import {
  FALLBACK_SPONSORED_SLOTS,
  fetchSponsoredSlots,
  selectContextualSponsorSlot,
  trackActivityEvent,
  upsertUserProfile,
  type SponsoredSlot,
} from './lib/authService';
import {
  loadSavedResumeSkills,
  saveResumeSkillsLocally,
} from './lib/resumeMatcher';
import { companyRecordToPin } from './lib/globalDirectory';
import {
  createDebouncedBoundsFetcher,
  fetchActiveTechEvents,
  fetchCompaniesInBounds,
  fetchCompanyDetails,
  MOVEEND_DEBOUNCE_MS,
  type RadarQueryFilters,
} from './lib/radarApi';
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

function getInitialCityFromUrl(): CityKey {
  try {
    const param = new URLSearchParams(window.location.search).get('city');
    if (param) {
      const match = CITY_VIEWPORTS.find((v) => v.key.toLowerCase() === param.toLowerCase());
      if (match) return match.key;
    }
  } catch {
    // ignore
  }
  return 'Hyderabad';
}

function getInitialSearchFromUrl(): string {
  try {
    return new URLSearchParams(window.location.search).get('q') ?? '';
  } catch {
    return '';
  }
}

export function App() {
  const [filters, setFilters] = useState<FilterState>(() => ({
    ...DEFAULT_FILTERS,
    city: getInitialCityFromUrl(),
    searchQuery: getInitialSearchFromUrl(),
  }));
  const [viewportTrigger, setViewportTrigger] = useState(0);
  const [hasBounds, setHasBounds] = useState(false);
  const [pins, setPins] = useState<CompanyPin[]>([]);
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
  const [isDashboardOpen, setIsDashboardOpen] = useState(false);
  const [isResumeMatchOpen, setIsResumeMatchOpen] = useState(false);
  const [isUnconfirmedOpen, setIsUnconfirmedOpen] = useState(false);
  const [mobileView, setMobileView] = useState<'map' | 'list'>('map');
  const [localResumeSkills, setLocalResumeSkills] = useState<string[]>(() =>
    loadSavedResumeSkills()
  );
  const [drawerSponsorSlots, setDrawerSponsorSlots] = useState<SponsoredSlot[]>(
    FALLBACK_SPONSORED_SLOTS.filter((s) => s.slotLocation === 'company_drawer')
  );
  const [hackathonSponsorSlots, setHackathonSponsorSlots] = useState<SponsoredSlot[]>(
    FALLBACK_SPONSORED_SLOTS.filter((s) => s.slotLocation === 'hackathons_panel')
  );

  // Domain hooks
  const {
    authUser,
    userProfile,
    setUserProfile,
    savedCompanies,
    appliedJobs,
    isAuthOpen,
    setIsAuthOpen,
    isProfileOpen,
    setIsProfileOpen,
    handleSignOut,
    handleToggleSaveCompany,
    handleTrackApplied,
  } = useAuthProfile();

  const {
    globalLookupMap,
    globalResults,
    isSearchingGlobal,
    registerAndCacheGlobalCompany,
  } = useGlobalSearch(filters.searchQuery);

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

  useEffect(() => {
    const fetcher = boundsFetcherRef.current;
    return () => fetcher.cancel();
  }, []);

  // Load sponsored slots & active tech events on mount
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchSponsoredSlots('company_drawer'),
      fetchSponsoredSlots('hackathons_panel'),
      fetchActiveTechEvents(),
    ]).then(([drawerSlots, hackSlots, evs]) => {
      if (cancelled) return;
      if (drawerSlots.length > 0) setDrawerSponsorSlots(drawerSlots);
      if (hackSlots.length > 0) setHackathonSponsorSlots(hackSlots);
      setTechEvents(evs);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Open sign-in modal when navigated from LandingPage "Sign in" button (/map?auth=1)
  useEffect(() => {
    const authParam = new URLSearchParams(window.location.search).get('auth');
    if (authParam === '1' && !authUser) {
      setIsAuthOpen(true);
    }
  }, [authUser, setIsAuthOpen]);

  // Deep-link /?company=<id> from SEO company pages
  useEffect(() => {
    const companyParam = new URLSearchParams(window.location.search).get('company');
    if (!companyParam) return;
    let cancelled = false;
    setSelectedPinId(companyParam);
    setIsLoadingCompany(true);
    fetchCompanyDetails(companyParam).then((res) => {
      if (cancelled) return;
      if (res.company) {
        setSelectedCompany(res.company);
        setFlyToTarget({ center: res.company.coordinates, zoom: 12.6, trigger: 1 });
      }
      setIsLoadingCompany(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Re-query immediately when filters change
  useEffect(() => {
    const currentBounds = mapBoundsRef.current;
    if (!currentBounds) return;
    let cancelled = false;
    fetchCompaniesInBounds(currentBounds, queryFilters).then((result) => {
      if (!cancelled) setPins(result.pins);
    });
    return () => {
      cancelled = true;
    };
  }, [queryFilters]);

  const handleBoundsChange = useCallback((bounds: MapBounds) => {
    mapBoundsRef.current = bounds;
    boundsFetcherRef.current.schedule(bounds, queryFiltersRef.current, (result) => {
      setPins(result.pins);
      setHasBounds(true);
    });
  }, []);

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

  const handleSelectPin = useCallback(
    async (pin: CompanyPin | null) => {
      if (!pin) {
        detailRequestSeqRef.current += 1;
        setSelectedPinId(null);
        setSelectedCompany(null);
        setIsLoadingCompany(false);
        return;
      }

      trackActivityEvent({
        userId: authUser?.id,
        eventType: 'company_view',
        companyId: pin.id,
        targetLabel: pin.name,
        city: pin.city,
        careerStatus: userProfile?.careerStatus,
      });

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
        if (detailRequestSeqRef.current === reqSeq) setSelectedCompany(result.company);
      } finally {
        if (detailRequestSeqRef.current === reqSeq) setIsLoadingCompany(false);
      }
    },
    [globalLookupMap, authUser?.id, userProfile?.careerStatus]
  );

  const handleSelectGlobalCompany = useCallback(
    (company: CompanyRecord) => {
      setSelectedPinId(company.id);
      setSelectedCompany(company);
      setIsLoadingCompany(false);
      setFlyToTarget((prev) => ({
        center: company.coordinates,
        zoom: 12.2,
        trigger: (prev?.trigger ?? 0) + 1,
      }));
      registerAndCacheGlobalCompany(company, (cached) => {
        setSelectedCompany((cur) => (cur && cur.id === cached.id ? cached : cur));
      });
    },
    [registerAndCacheGlobalCompany]
  );

  const activeDrawerSponsorSlot = useMemo(
    () =>
      selectContextualSponsorSlot(drawerSponsorSlots, {
        industry: selectedCompany?.industry,
        city: selectedCompany?.city,
        targetRoles: userProfile?.targetRoles,
        preferredCities: userProfile?.preferredCities,
      }),
    [drawerSponsorSlots, selectedCompany?.industry, selectedCompany?.city, userProfile?.targetRoles, userProfile?.preferredCities]
  );

  const activeHackathonSponsorSlot = useMemo(
    () =>
      selectContextualSponsorSlot(hackathonSponsorSlots, {
        city: activeViewport.label,
        targetRoles: userProfile?.targetRoles,
        preferredCities: userProfile?.preferredCities,
      }),
    [hackathonSponsorSlots, activeViewport.label, userProfile?.targetRoles, userProfile?.preferredCities]
  );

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
    () =>
      visiblePins.reduce(
        (sum, p) => sum + p.fresherOpenings + p.experiencedCount + p.internshipCount,
        0
      ),
    [visiblePins]
  );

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

  const effectiveUserSkills = useMemo(() => {
    const merged = new Set<string>();
    for (const s of userProfile?.skills ?? []) {
      if (s.trim()) merged.add(s.trim());
    }
    for (const s of localResumeSkills) {
      if (s.trim()) merged.add(s.trim());
    }
    return Array.from(merged);
  }, [userProfile?.skills, localResumeSkills]);

  const handleSaveResumeSkills = useCallback(
    async (nextSkills: string[]) => {
      setLocalResumeSkills(nextSkills);
      saveResumeSkillsLocally(nextSkills);
      if (authUser && userProfile) {
        const updated = { ...userProfile, skills: nextSkills };
        setUserProfile(updated);
        await upsertUserProfile(updated);
      }
    },
    [authUser, userProfile, setUserProfile]
  );

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-slate-100">
      <Suspense
        fallback={
          <div className="flex h-full w-full items-center justify-center bg-slate-100 text-xs font-semibold text-slate-400">
            Loading live hiring map...
          </div>
        }
      >
        <RadarMap
          pins={visiblePins}
          selectedCompanyId={selectedPinId}
          activeViewport={activeViewport}
          viewportTrigger={viewportTrigger}
          flyToTarget={flyToTarget}
          highlightLayoffs={filters.layoffAlerts}
          onSelectPin={handleSelectPin}
          onBoundsChange={handleBoundsChange}
          onOpenUnconfirmed={() => setIsUnconfirmedOpen(true)}
        />
      </Suspense>

      <TopFilterBar
        filters={filters}
        visibleCount={visiblePins.length}
        totalOpenings={totalOpenings}
        isDrawerOpen={Boolean(selectedPinId) || showHackathonsPanel}
        signalCounts={signalCounts}
        globalResults={globalResults}
        isSearchingGlobal={isSearchingGlobal}
        isAuthenticated={Boolean(authUser)}
        userProfile={userProfile}
        resumeSkillCount={effectiveUserSkills.length}
        onCitySelect={(city: CityKey) => {
          setFilters((prev) => ({ ...prev, city }));
          setViewportTrigger((n) => n + 1);
        }}
        onSectorChange={(sector: 'All' | Sector) => setFilters((prev) => ({ ...prev, sector }))}
        onToggleSignal={(key) => setFilters((prev) => ({ ...prev, [key]: !prev[key] }))}
        onSearchChange={(searchQuery) => setFilters((prev) => ({ ...prev, searchQuery }))}
        onSelectGlobalCompany={handleSelectGlobalCompany}
        onResetFilters={() => setFilters((prev) => ({ ...DEFAULT_FILTERS, city: prev.city }))}
        onOpenAuditModal={() => setIsAuditOpen(true)}
        onOpenResumeMatch={() => setIsResumeMatchOpen(true)}
        onOpenAuthModal={() => setIsAuthOpen(true)}
        onOpenProfileModal={() => setIsDashboardOpen(true)}
        onSignOut={handleSignOut}
      />

      {mobileView === 'list' && !showHackathonsPanel && (
        <MobileCompanyList
          pins={visiblePins}
          cityLabel={activeViewport.label}
          onSelectPin={(pin) => {
            void handleSelectPin(pin);
          }}
        />
      )}

      {!selectedCompany && !isLoadingCompany && !showHackathonsPanel && (
        <div className="fixed bottom-4 left-1/2 z-20 -translate-x-1/2 md:hidden">
          <button
            id="mobile-map-list-toggle"
            type="button"
            onClick={() => setMobileView((v) => (v === 'map' ? 'list' : 'map'))}
            style={{ backgroundColor: '#0f172a', color: '#ffffff' }}
            className="flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-bold shadow-xl ring-1 ring-white/20 active:scale-95 transition-transform cursor-pointer"
          >
            {mobileView === 'map' ? (
              <>
                <List className="h-3.5 w-3.5 text-sky-400" />
                <span>List View ({visiblePins.length})</span>
              </>
            ) : (
              <>
                <MapIcon className="h-3.5 w-3.5 text-sky-400" />
                <span>Map View</span>
              </>
            )}
          </button>
        </div>
      )}

      {hasBounds && visiblePins.length === 0 && hasActiveFilters && !showHackathonsPanel && mobileView === 'map' && (
        <div className="bento-surface fixed left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 flex items-center gap-3 rounded-2xl px-4 py-3 text-xs font-medium text-slate-700">
          <span>No companies match the active filters in this map view.</span>
          <button
            type="button"
            onClick={() => setFilters((prev) => ({ ...DEFAULT_FILTERS, city: prev.city }))}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>
      )}

      <Suspense fallback={null}>
        {(selectedCompany || isLoadingCompany) && (
          <CompanyDrawer
            company={selectedCompany}
            isLoading={isLoadingCompany}
            preferredTab={preferredTab}
            isSaved={Boolean(selectedCompany && savedCompanies[selectedCompany.id])}
            appliedJobs={appliedJobs}
            sponsoredSlot={activeDrawerSponsorSlot}
            userId={authUser?.id ?? null}
            careerStatus={userProfile?.careerStatus}
            userSkills={effectiveUserSkills}
            onToggleSave={handleToggleSaveCompany}
            onTrackApplied={handleTrackApplied}
            onOpenResumeMatch={() => setIsResumeMatchOpen(true)}
            onClose={() => handleSelectPin(null)}
          />
        )}

        {showHackathonsPanel && (
          <HackathonsPanel
            events={techEvents}
            globalOnlineOnly={filters.globalOnline}
            cityLabel={activeViewport.label}
            sponsoredSlot={activeHackathonSponsorSlot}
            userId={authUser?.id ?? null}
            careerStatus={userProfile?.careerStatus}
            onToggleGlobalOnline={() =>
              setFilters((prev) => ({ ...prev, globalOnline: !prev.globalOnline }))
            }
            onClose={() =>
              setFilters((prev) => ({ ...prev, hackathons: false, globalOnline: false }))
            }
          />
        )}

        {isAuditOpen && (
          <PipelineAuditModal isOpen={isAuditOpen} onClose={() => setIsAuditOpen(false)} />
        )}

        {isUnconfirmedOpen && (
          <UnconfirmedJobsModal
            isOpen={isUnconfirmedOpen}
            onClose={() => setIsUnconfirmedOpen(false)}
          />
        )}

        {isResumeMatchOpen && (
          <ResumeMatchModal
            isOpen={isResumeMatchOpen}
            initialSkills={effectiveUserSkills}
            isAuthenticated={Boolean(authUser)}
            onSaveSkills={handleSaveResumeSkills}
            onSelectCompany={(companyId, companyName, companyCity, companyHub) => {
              setIsResumeMatchOpen(false);
              const existingPin = pins.find((p) => p.id === companyId);
              if (existingPin) {
                setFlyToTarget((prev) => ({
                  center: existingPin.coordinates,
                  zoom: 12.6,
                  trigger: (prev?.trigger ?? 0) + 1,
                }));
                void handleSelectPin(existingPin);
              } else {
                void handleSelectPin({
                  id: companyId,
                  name: companyName,
                  shortCode: companyName.slice(0, 2).toUpperCase(),
                  sector: 'IT',
                  industry: '',
                  city: companyCity,
                  hub: companyHub,
                  hiringMomentum: 'Active Hiring',
                  coordinates: [78.38, 17.44],
                  fresherOpenings: 0,
                  fresherRoleCount: 0,
                  experiencedCount: 0,
                  internshipCount: 0,
                  hackathonCount: 0,
                  layoffCount: 0,
                });
              }
            }}
            onClose={() => setIsResumeMatchOpen(false)}
          />
        )}

        {isAuthOpen && (
          <AuthModal
            isOpen={isAuthOpen}
            onClose={() => setIsAuthOpen(false)}
            onSuccess={() => setIsAuthOpen(false)}
          />
        )}

        {authUser && userProfile && isDashboardOpen && (
          <ProfileDashboardModal
            isOpen={isDashboardOpen}
            profile={userProfile}
            savedCompanies={savedCompanies}
            appliedJobs={appliedJobs}
            onClose={() => setIsDashboardOpen(false)}
            onEditProfile={() => {
              setIsDashboardOpen(false);
              setIsProfileOpen(true);
            }}
            onProfileUpdated={(updated) => setUserProfile(updated)}
            onJumpToCompany={(companyId, coords) => {
              setFlyToTarget((prev) => ({
                center: coords,
                zoom: 12.6,
                trigger: (prev?.trigger ?? 0) + 1,
              }));
              void handleSelectPin({
                id: companyId,
                name: savedCompanies[companyId]?.name ?? companyId,
                shortCode: savedCompanies[companyId]?.shortCode ?? 'CO',
                sector: savedCompanies[companyId]?.sector ?? 'IT',
                industry: savedCompanies[companyId]?.industry ?? '',
                city: savedCompanies[companyId]?.city ?? '',
                hub: savedCompanies[companyId]?.hub ?? '',
                hiringMomentum: 'Selective',
                coordinates: coords,
                fresherOpenings: 0,
                fresherRoleCount: 0,
                experiencedCount: 0,
                internshipCount: 0,
                hackathonCount: 0,
                layoffCount: 0,
              });
            }}
            onUpdateJobStatus={handleTrackApplied}
            onSignOut={handleSignOut}
          />
        )}

        {authUser && userProfile && isProfileOpen && (
          <OnboardingModal
            isOpen={isProfileOpen}
            initialProfile={userProfile}
            onSaved={(updated) => setUserProfile(updated)}
            onClose={() => setIsProfileOpen(false)}
          />
        )}
      </Suspense>
    </main>
  );
}

export default App;
