import { SEED_COMPANIES } from '../data/companies';
import type {
  CompanyPin,
  CompanyRecord,
  FilterState,
  FresherRole,
  HackathonEvent,
  HubName,
  InternshipRole,
  LayoffAlert,
  MapBounds,
} from '../types/company';
import { isSupabaseConfigured, supabase } from './supabase';

export const MOVEEND_DEBOUNCE_MS = 300;

export type RadarQueryFilters = Pick<
  FilterState,
  'sector' | 'fresher' | 'internship' | 'hackathons' | 'layoffAlerts' | 'searchQuery'
>;

export interface BoundsQueryResult {
  pins: CompanyPin[];
  source: 'supabase' | 'mock';
}

export interface CompanyDetailsResult {
  company: CompanyRecord | null;
  source: 'supabase' | 'mock';
}

interface RpcCompanyInBoundsRow {
  id: string;
  name: string;
  short_code: string;
  sector: 'IT' | 'Non-IT';
  industry: string;
  city: string;
  hub: string;
  hiring_momentum: 'Active Hiring' | 'Selective' | 'Caution';
  lng: number;
  lat: number;
  fresher_openings: number;
  fresher_role_count: number;
  experienced_count?: number;
  internship_count: number;
  hackathon_count: number;
  layoff_count: number;
}

interface DbCompanyRow {
  id: string;
  name: string;
  short_code: string;
  sector: 'IT' | 'Non-IT';
  industry: string;
  city: 'Hyderabad' | 'Bengaluru' | 'Pune';
  hub: HubName;
  address: string;
  headcount_india: string;
  tier: CompanyRecord['tier'];
  hiring_momentum: CompanyRecord['hiringMomentum'];
  careers_url: string;
  tagline: string;
}

interface DbJobIntakeRow {
  id: string;
  intake_type: 'fresher' | 'internship' | 'walk_in' | 'experienced';
  title: string;
  compensation: string;
  batch_or_duration: string;
  work_mode: 'Onsite' | 'Hybrid' | 'Remote';
  ppo_chance: 'High' | 'Moderate' | 'Performance-based' | null;
  skills: string[] | null;
  openings: number;
  posted_ago: string;
  apply_url: string;
}

interface DbTechEventRow {
  id: string;
  name: string;
  prize_pool: string;
  hiring_track: boolean;
  deadline: string;
  format: HackathonEvent['format'];
  status: HackathonEvent['status'];
  register_url: string;
}

interface DbLayoffEventRow {
  id: string;
  severity: LayoffAlert['severity'];
  event_date: string;
  affected_units: string;
  estimated_impact: string;
  summary: string;
  source: string;
}

function toPinSummary(company: CompanyRecord): CompanyPin {
  return {
    id: company.id,
    name: company.name,
    shortCode: company.shortCode,
    sector: company.sector,
    industry: company.industry,
    city: company.city,
    hub: company.hub,
    hiringMomentum: company.hiringMomentum,
    coordinates: company.coordinates,
    fresherOpenings: company.fresherRoles.reduce((sum, r) => sum + r.openings, 0),
    fresherRoleCount: company.fresherRoles.length,
    experiencedCount: company.experiencedRoles?.length ?? 0,
    internshipCount: company.internships.length,
    hackathonCount: company.hackathons.length,
    layoffCount: company.layoffAlerts.length,
  };
}

function isWithinBounds([lng, lat]: [number, number], bounds: MapBounds): boolean {
  return (
    lng >= bounds.minLng &&
    lng <= bounds.maxLng &&
    lat >= bounds.minLat &&
    lat <= bounds.maxLat
  );
}

function queryMockCompaniesInBounds(
  bounds: MapBounds,
  filters: RadarQueryFilters
): CompanyPin[] {
  const query = filters.searchQuery.trim().toLowerCase();

  return SEED_COMPANIES.filter((company) => {
    if (!isWithinBounds(company.coordinates, bounds)) {
      return false;
    }
    if (filters.sector !== 'All' && company.sector !== filters.sector) {
      return false;
    }
    if (filters.fresher && company.fresherRoles.length === 0) {
      return false;
    }
    if (filters.internship && company.internships.length === 0) {
      return false;
    }
    if (filters.hackathons && company.hackathons.length === 0) {
      return false;
    }
    if (filters.layoffAlerts && company.layoffAlerts.length === 0) {
      return false;
    }
    if (query) {
      const haystack = [
        company.name,
        company.hub,
        company.city,
        company.industry,
        ...company.fresherRoles.flatMap((r) => [r.title, ...r.skills]),
        ...company.internships.flatMap((i) => [i.title, ...i.skills]),
        ...company.hackathons.map((h) => h.name),
      ]
        .join(' ')
        .toLowerCase();

      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  }).map(toPinSummary);
}

/**
 * Fetches companies inside the given MapLibre bounding box using the PostGIS
 * `get_companies_in_bounds` RPC, with automatic fallback to local mock data
 * whenever Supabase env keys are not configured or the RPC is unavailable.
 */
export async function fetchCompaniesInBounds(
  bounds: MapBounds,
  filters: RadarQueryFilters
): Promise<BoundsQueryResult> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      pins: queryMockCompaniesInBounds(bounds, filters),
      source: 'mock',
    };
  }

  try {
    const { data, error } = await supabase.rpc('get_companies_in_bounds', {
      min_lng: bounds.minLng,
      min_lat: bounds.minLat,
      max_lng: bounds.maxLng,
      max_lat: bounds.maxLat,
      sector_filter: filters.sector === 'All' ? null : filters.sector,
      only_fresher: filters.fresher,
      only_internship: filters.internship,
      only_hackathons: filters.hackathons,
      only_layoffs: filters.layoffAlerts,
      search_query: filters.searchQuery.trim() || null,
    });

    if (error) {
      console.warn('[HireRadar] get_companies_in_bounds RPC failed; falling back to local seed:', error.message);
      return {
        pins: queryMockCompaniesInBounds(bounds, filters),
        source: 'mock',
      };
    }

    const rows = (data ?? []) as RpcCompanyInBoundsRow[];
    const pins: CompanyPin[] = rows.map((row) => ({
      id: row.id,
      name: row.name,
      shortCode: row.short_code,
      sector: row.sector,
      industry: row.industry,
      city: row.city,
      hub: row.hub,
      hiringMomentum: row.hiring_momentum,
      coordinates: [row.lng, row.lat],
      fresherOpenings: row.fresher_openings ?? 0,
      fresherRoleCount: row.fresher_role_count ?? 0,
      experiencedCount: row.experienced_count ?? 0,
      internshipCount: row.internship_count ?? 0,
      hackathonCount: row.hackathon_count ?? 0,
      layoffCount: row.layoff_count ?? 0,
    }));

    return { pins, source: 'supabase' };
  } catch (err) {
    console.warn('[HireRadar] Unexpected error calling get_companies_in_bounds; falling back to local seed:', err);
    return {
      pins: queryMockCompaniesInBounds(bounds, filters),
      source: 'mock',
    };
  }
}

/**
 * Fetches full company intelligence (job_intakes, tech_events, layoff_events)
 * when a map pin is clicked, with automatic fallback to local mock data.
 */
export async function fetchCompanyDetails(
  companyId: string,
  pinCoordinates?: [number, number]
): Promise<CompanyDetailsResult> {
  const fallback = SEED_COMPANIES.find((c) => c.id === companyId) ?? null;

  if (!isSupabaseConfigured || !supabase) {
    return { company: fallback, source: 'mock' };
  }

  try {
    const [companyRes, intakesRes, eventsRes, layoffsRes] = await Promise.all([
      supabase
        .from('companies')
        .select(
          'id, name, short_code, sector, industry, city, hub, address, headcount_india, tier, hiring_momentum, careers_url, tagline'
        )
        .eq('id', companyId)
        .maybeSingle(),
      supabase
        .from('job_intakes')
        .select(
          'id, intake_type, title, compensation, batch_or_duration, work_mode, ppo_chance, skills, openings, posted_ago, apply_url'
        )
        .eq('company_id', companyId)
        .eq('is_active', true),
      supabase
        .from('tech_events')
        .select('id, name, prize_pool, hiring_track, deadline, format, status, register_url')
        .eq('company_id', companyId)
        .eq('is_active', true),
      supabase
        .from('layoff_events')
        .select('id, severity, event_date, affected_units, estimated_impact, summary, source')
        .eq('company_id', companyId)
        .eq('is_active', true),
    ]);

    if (companyRes.error || !companyRes.data) {
      console.warn('[HireRadar] Failed to fetch company details from Supabase; falling back to local seed:', companyRes.error?.message);
      return { company: fallback, source: 'mock' };
    }

    const c = companyRes.data as DbCompanyRow;
    const intakes = (intakesRes.data ?? []) as DbJobIntakeRow[];
    const events = (eventsRes.data ?? []) as DbTechEventRow[];
    const layoffs = (layoffsRes.data ?? []) as DbLayoffEventRow[];

    const mapRole = (item: DbJobIntakeRow): FresherRole => ({
      id: item.id,
      title: item.title,
      ctcLpa: item.compensation,
      batch: item.batch_or_duration,
      mode: item.work_mode,
      skills: item.skills ?? [],
      openings: item.openings,
      postedAgo: item.posted_ago,
      applyUrl: item.apply_url,
    });

    const fresherRoles: FresherRole[] = intakes
      .filter((item) => item.intake_type === 'fresher' || item.intake_type === 'walk_in')
      .map(mapRole);

    const experiencedRoles: FresherRole[] = intakes
      .filter((item) => item.intake_type === 'experienced')
      .map(mapRole);

    const internships: InternshipRole[] = intakes
      .filter((item) => item.intake_type === 'internship')
      .map((item) => ({
        id: item.id,
        title: item.title,
        stipendMonthly: item.compensation,
        duration: item.batch_or_duration,
        ppoChance: item.ppo_chance ?? 'Performance-based',
        skills: item.skills ?? [],
        postedAgo: item.posted_ago,
        applyUrl: item.apply_url,
      }));

    const hackathons: HackathonEvent[] = events.map((ev) => ({
      id: ev.id,
      name: ev.name,
      prizePool: ev.prize_pool,
      hiringTrack: ev.hiring_track,
      deadline: ev.deadline,
      format: ev.format,
      status: ev.status,
      registerUrl: ev.register_url,
    }));

    const layoffAlerts: LayoffAlert[] = layoffs.map((l) => ({
      id: l.id,
      severity: l.severity,
      date: l.event_date,
      affectedUnits: l.affected_units,
      estimatedImpact: l.estimated_impact,
      summary: l.summary,
      source: l.source,
    }));

    const company: CompanyRecord = {
      id: c.id,
      name: c.name,
      shortCode: c.short_code,
      sector: c.sector,
      industry: c.industry,
      city: c.city,
      hub: c.hub,
      address: c.address,
      coordinates: pinCoordinates ?? fallback?.coordinates ?? [78.38, 17.44],
      headcountIndia: c.headcount_india,
      tier: c.tier,
      hiringMomentum: c.hiring_momentum,
      careersUrl: c.careers_url,
      tagline: c.tagline,
      fresherRoles,
      experiencedRoles,
      internships,
      hackathons,
      layoffAlerts,
    };

    return { company, source: 'supabase' };
  } catch (err) {
    console.warn('[HireRadar] Unexpected error fetching company details; falling back to local seed:', err);
    return { company: fallback, source: 'mock' };
  }
}

/**
 * Creates a debounced bounds query controller (default 300ms) for MapLibre `moveend`
 * events with built-in stale-request protection so out-of-order responses are ignored.
 */
export function createDebouncedBoundsFetcher(delayMs = MOVEEND_DEBOUNCE_MS) {
  let timerId: ReturnType<typeof setTimeout> | null = null;
  let requestSeq = 0;

  return {
    schedule(
      bounds: MapBounds,
      filters: RadarQueryFilters,
      onResult: (result: BoundsQueryResult) => void,
      onLoadingChange?: (loading: boolean) => void
    ) {
      if (timerId !== null) {
        clearTimeout(timerId);
      }

      timerId = setTimeout(async () => {
        const currentSeq = ++requestSeq;
        onLoadingChange?.(true);
        try {
          const result = await fetchCompaniesInBounds(bounds, filters);
          if (currentSeq === requestSeq) {
            onResult(result);
          }
        } finally {
          if (currentSeq === requestSeq) {
            onLoadingChange?.(false);
          }
        }
      }, delayMs);
    },

    cancel() {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      requestSeq += 1;
    },
  };
}
