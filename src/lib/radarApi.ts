import { SEED_COMPANIES } from '../data/companies';
import type {
  CompanyPin,
  CompanyRecord,
  FilterState,
  FresherRole,
  HackathonEvent,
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
  city: string;
  hub: string;
  address: string;
  headcount_india: string;
  tier: CompanyRecord['tier'];
  hiring_momentum: CompanyRecord['hiringMomentum'];
  website_url?: string | null;
  careers_url: string;
  country_code?: string | null;
  directory_source?: string | null;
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
  source_tier?: string | null;
  source_list?: string[] | null;
  duplicate_hits?: number | null;
}

export interface PipelineAuditStats {
  source: 'supabase' | 'mock';
  totalActiveJobs: number;
  byTier: {
    ATS_DIRECT: number;
    WORKDAY_PORTAL: number;
    AGGREGATOR_API: number;
    LINKEDIN_GUEST: number;
  };
  totalDuplicatesMerged: number;
  prunedLast7Days: number;
  sampleMergedJobs: Array<{
    id: string;
    title: string;
    sourceTier: string;
    sourceList: string[];
    duplicateHits: number;
  }>;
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
    const zoom = bounds.zoom ?? 11;
    const maxResults = zoom < 6 ? 1000 : zoom < 10 ? 1200 : 1500;

    const baseParams = {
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
    };

    let { data, error } = await supabase.rpc('get_companies_in_bounds', {
      ...baseParams,
      max_results: maxResults,
    });

    // Graceful fallback if the 11-arg Track #3 RPC migration hasn't been applied yet
    if (error && error.message?.includes('max_results')) {
      const retry = await supabase.rpc('get_companies_in_bounds', baseParams);
      data = retry.data;
      error = retry.error;
    }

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
        .select('*')
        .eq('id', companyId)
        .maybeSingle(),
      supabase
        .from('job_intakes')
        .select('*')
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
      sourceTier: item.source_tier ?? undefined,
      sourceList: item.source_list ?? undefined,
      duplicateHits: item.duplicate_hits ?? 0,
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
        sourceTier: item.source_tier ?? undefined,
        sourceList: item.source_list ?? undefined,
        duplicateHits: item.duplicate_hits ?? 0,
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
      websiteUrl: c.website_url || undefined,
      careersUrl: c.careers_url,
      countryCode: c.country_code || undefined,
      directorySource: c.directory_source || undefined,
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

/**
 * Queries Supabase `job_intakes` for live 4-tier ingestion counts, deduplicated
 * cross-posted merges, and stale jobs pruned in the last 7 days.
 */
export async function fetchPipelineAuditStats(): Promise<PipelineAuditStats> {
  const emptyByTier = {
    ATS_DIRECT: 0,
    WORKDAY_PORTAL: 0,
    AGGREGATOR_API: 0,
    LINKEDIN_GUEST: 0,
  };

  if (!isSupabaseConfigured || !supabase) {
    const mockTotal = SEED_COMPANIES.reduce(
      (sum, c) => sum + c.fresherRoles.length + c.internships.length,
      0
    );
    return {
      source: 'mock',
      totalActiveJobs: mockTotal,
      byTier: { ...emptyByTier, ATS_DIRECT: mockTotal },
      totalDuplicatesMerged: 0,
      prunedLast7Days: 0,
      sampleMergedJobs: [],
    };
  }

  try {
    const { data, error } = await supabase
      .from('job_intakes')
      .select('id, title, source_tier, source_list, duplicate_hits, is_active, closed_at')
      .limit(2000);

    if (error || !data) {
      // Fallback if provenance columns aren't migrated yet
      const basic = await supabase
        .from('job_intakes')
        .select('id, is_active')
        .limit(2000);
      const activeCount = (basic.data ?? []).filter((r) => r.is_active).length;
      return {
        source: 'supabase',
        totalActiveJobs: activeCount,
        byTier: { ...emptyByTier, ATS_DIRECT: activeCount },
        totalDuplicatesMerged: 0,
        prunedLast7Days: 0,
        sampleMergedJobs: [],
      };
    }

    const byTier = { ...emptyByTier };
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    let totalActiveJobs = 0;
    let totalDuplicatesMerged = 0;
    let prunedLast7Days = 0;
    const sampleMergedJobs: PipelineAuditStats['sampleMergedJobs'] = [];

    for (const row of data as Array<{
      id: string;
      title: string;
      source_tier?: string | null;
      source_list?: string[] | null;
      duplicate_hits?: number | null;
      is_active: boolean;
      closed_at?: string | null;
    }>) {
      if (row.is_active) {
        totalActiveJobs += 1;
        const tier = (row.source_tier || 'ATS_DIRECT') as keyof typeof byTier;
        if (tier in byTier) {
          byTier[tier] += 1;
        } else {
          byTier.ATS_DIRECT += 1;
        }
        const hits = Number(row.duplicate_hits || 0);
        const list = row.source_list && row.source_list.length > 0 ? row.source_list : [tier];
        if (hits > 0 || list.length > 1) {
          totalDuplicatesMerged += Math.max(hits, list.length - 1);
          if (sampleMergedJobs.length < 8) {
            sampleMergedJobs.push({
              id: row.id,
              title: row.title,
              sourceTier: tier,
              sourceList: list,
              duplicateHits: Math.max(hits, list.length - 1),
            });
          }
        }
      } else if (row.closed_at) {
        const closedMs = Date.parse(row.closed_at);
        if (!Number.isNaN(closedMs) && closedMs >= sevenDaysAgo) {
          prunedLast7Days += 1;
        }
      }
    }

    return {
      source: 'supabase',
      totalActiveJobs,
      byTier,
      totalDuplicatesMerged,
      prunedLast7Days,
      sampleMergedJobs,
    };
  } catch {
    return {
      source: 'mock',
      totalActiveJobs: 0,
      byTier: emptyByTier,
      totalDuplicatesMerged: 0,
      prunedLast7Days: 0,
      sampleMergedJobs: [],
    };
  }
}

/**
 * Fetches active city-pinned & Global Online hackathons, hiring challenges, and
 * tech meetups from `public.tech_events`, auto-filtering past deadlines.
 */
export async function fetchActiveTechEvents(): Promise<HackathonEvent[]> {
  const fallbackEvents: HackathonEvent[] = SEED_COMPANIES.flatMap((c) =>
    c.hackathons.map((h) => ({
      ...h,
      organizationName: c.name,
      eventType: h.hiringTrack ? 'Hiring Hackathon' : 'Open Hackathon',
      isOnline: h.format === 'Virtual',
      hostCity: h.format === 'Virtual' ? 'Global Online' : c.city,
      sourceList: ['OFFICIAL'],
    }))
  );

  if (!isSupabaseConfigured || !supabase) {
    return fallbackEvents;
  }

  try {
    const { data, error } = await supabase
      .from('tech_events')
      .select('*')
      .eq('is_active', true)
      .limit(150);

    if (error || !data || data.length === 0) {
      return fallbackEvents;
    }

    const now = Date.now();
    const mapped: HackathonEvent[] = [];

    for (const ev of data as Array<Record<string, unknown>>) {
      const regDeadline = ev.registration_deadline ? String(ev.registration_deadline) : undefined;
      if (regDeadline) {
        const ms = Date.parse(regDeadline);
        if (!Number.isNaN(ms) && ms < now) continue;
      }

      mapped.push({
        id: String(ev.id),
        name: String(ev.name || ''),
        organizationName: ev.organization_name ? String(ev.organization_name) : undefined,
        eventType: ev.event_type ? String(ev.event_type) : 'Open Hackathon',
        prizePool: String(ev.prize_pool || 'Prizes & Swag'),
        hiringTrack: Boolean(ev.hiring_track),
        deadline: String(ev.deadline || 'Open Now'),
        registrationDeadline: regDeadline,
        format: (ev.format as HackathonEvent['format']) || 'Virtual',
        status: (ev.status as HackathonEvent['status']) || 'Open',
        isOnline: Boolean(ev.is_online ?? ev.format === 'Virtual'),
        hostCity: ev.host_city ? String(ev.host_city) : undefined,
        countryCode: ev.country_code ? String(ev.country_code) : undefined,
        themes: Array.isArray(ev.themes) ? (ev.themes as string[]) : undefined,
        sourceList: Array.isArray(ev.source_list) ? (ev.source_list as string[]) : undefined,
        registerUrl: String(ev.register_url || ''),
      });
    }

    return mapped.length > 0 ? mapped : fallbackEvents;
  } catch {
    return fallbackEvents;
  }
}

export interface MatchedJobSummary {
  id: string;
  companyId: string;
  companyName: string;
  companyCity: string;
  companyHub: string;
  title: string;
  intakeType: string;
  workMode: string;
  compensation: string;
  applyUrl: string;
  sourceTier?: string;
  score: number;
  tier: 'strong' | 'good' | 'gap';
  matchedSkills: string[];
  missingSkills: string[];
}

/**
 * Scores active jobs across HireRadar against the user's resume skills and returns the top matches.
 */
export async function fetchTopMatchingJobs(
  userSkills: string[],
  limit = 24
): Promise<{ matches: MatchedJobSummary[]; totalScanned: number }> {
  if (!userSkills.length) return { matches: [], totalScanned: 0 };

  const { computeJobMatch } = await import('./resumeMatcher');

  const scoreSeedFallback = () => {
    const out: MatchedJobSummary[] = [];
    let scanned = 0;
    for (const c of SEED_COMPANIES) {
      const roles = [
        ...c.fresherRoles.map((r) => ({ ...r, intakeType: 'fresher' })),
        ...(c.experiencedRoles ?? []).map((r) => ({ ...r, intakeType: 'experienced' })),
      ];
      for (const r of roles) {
        scanned++;
        const match = computeJobMatch(userSkills, { title: r.title, skills: r.skills });
        if (!match || match.matchedSkills.length === 0) continue;
        out.push({
          id: r.id,
          companyId: c.id,
          companyName: c.name,
          companyCity: c.city,
          companyHub: c.hub,
          title: r.title,
          intakeType: r.intakeType,
          workMode: r.mode,
          compensation: r.ctcLpa,
          applyUrl: r.applyUrl,
          sourceTier: r.sourceTier,
          score: match.score,
          tier: match.tier,
          matchedSkills: match.matchedSkills,
          missingSkills: match.missingSkills,
        });
      }
    }
    out.sort((a, b) => b.score - a.score || b.matchedSkills.length - a.matchedSkills.length);
    return { matches: out.slice(0, limit), totalScanned: scanned };
  };

  if (!isSupabaseConfigured || !supabase) {
    return scoreSeedFallback();
  }

  try {
    const { data, error } = await supabase
      .from('job_intakes')
      .select(
        'id, company_id, intake_type, title, compensation, work_mode, skills, apply_url, source_tier, companies!inner(id, name, city, hub)'
      )
      .eq('is_active', true)
      .limit(450);

    if (error || !data || data.length === 0) {
      return scoreSeedFallback();
    }

    const out: MatchedJobSummary[] = [];
    for (const row of data as Array<Record<string, unknown>>) {
      const compRaw = row.companies;
      const comp = (Array.isArray(compRaw) ? compRaw[0] : compRaw) as
        | { id?: string; name?: string; city?: string; hub?: string }
        | undefined;
      if (!comp?.id || !comp?.name) continue;

      const title = String(row.title ?? '');
      const skills = Array.isArray(row.skills) ? (row.skills as string[]) : [];
      const match = computeJobMatch(userSkills, { title, skills });
      if (!match || match.matchedSkills.length === 0) continue;

      out.push({
        id: String(row.id),
        companyId: String(comp.id),
        companyName: String(comp.name),
        companyCity: String(comp.city ?? ''),
        companyHub: String(comp.hub ?? ''),
        title,
        intakeType: String(row.intake_type ?? 'fresher'),
        workMode: String(row.work_mode ?? 'Hybrid'),
        compensation: String(row.compensation ?? 'Competitive'),
        applyUrl: String(row.apply_url ?? ''),
        sourceTier: row.source_tier ? String(row.source_tier) : undefined,
        score: match.score,
        tier: match.tier,
        matchedSkills: match.matchedSkills,
        missingSkills: match.missingSkills,
      });
    }

    // Sort by best score, then prefer direct ATS links over Adzuna
    out.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.matchedSkills.length !== a.matchedSkills.length) {
        return b.matchedSkills.length - a.matchedSkills.length;
      }
      const aDirect = a.sourceTier === 'ATS_DIRECT' || a.sourceTier === 'WORKDAY_PORTAL' ? 0 : 1;
      const bDirect = b.sourceTier === 'ATS_DIRECT' || b.sourceTier === 'WORKDAY_PORTAL' ? 0 : 1;
      return aDirect - bDirect;
    });

    return { matches: out.slice(0, limit), totalScanned: data.length };
  } catch {
    return scoreSeedFallback();
  }
}

