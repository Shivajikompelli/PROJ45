import type { CompanyPin, CompanyRecord } from '../types/company';
import { isSupabaseConfigured, supabase } from './supabase';

interface WikidataSearchItem {
  id: string;
  label?: string;
  description?: string;
}

interface WikidataEntity {
  id: string;
  labels?: { en?: { value: string } };
  descriptions?: { en?: { value: string } };
  claims?: Record<
    string,
    Array<{
      mainsnak?: {
        datavalue?: {
          value?: unknown;
        };
      };
    }>
  >;
}

interface NominatimPlace {
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: {
    city?: string;
    town?: string;
    state?: string;
    country?: string;
    country_code?: string;
  };
}

function makeShortCode(name: string): string {
  const words = name
    .replace(/[^A-Za-z0-9 ]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'CO';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function inferSector(name: string, desc: string): 'IT' | 'Non-IT' {
  const blob = `${name} ${desc}`.toLowerCase();
  const itHints = [
    'software',
    'technology',
    'tech',
    'internet',
    'cloud',
    'semiconductor',
    'computer',
    'ai',
    'artificial intelligence',
    'fintech',
    'telecom',
    'consulting',
    'cyber',
    'electronics',
    'saas',
    'digital',
  ];
  return itHints.some((k) => blob.includes(k)) ? 'IT' : 'Non-IT';
}

function deriveCareersUrl(name: string, websiteUrl?: string): string {
  if (websiteUrl) {
    try {
      const u = new URL(websiteUrl.startsWith('http') ? websiteUrl : `https://${websiteUrl}`);
      return `${u.origin}/careers`;
    } catch {
      // fall through
    }
  }
  return `https://www.google.com/search?q=${encodeURIComponent(`${name} official careers jobs`)}`;
}

function extractStringClaim(entity: WikidataEntity, prop: string): string | undefined {
  const val = entity.claims?.[prop]?.[0]?.mainsnak?.datavalue?.value;
  return typeof val === 'string' ? val : undefined;
}

function extractCoordClaim(entity: WikidataEntity): [number, number] | undefined {
  const val = entity.claims?.P625?.[0]?.mainsnak?.datavalue?.value as
    | { longitude?: number; latitude?: number }
    | undefined;
  if (typeof val?.longitude === 'number' && typeof val?.latitude === 'number') {
    return [val.longitude, val.latitude];
  }
  return undefined;
}

function extractEntityIdClaim(entity: WikidataEntity, prop: string): string | undefined {
  const val = entity.claims?.[prop]?.[0]?.mainsnak?.datavalue?.value as { id?: string } | undefined;
  return typeof val?.id === 'string' ? val.id : undefined;
}

function extractEmployeesClaim(entity: WikidataEntity): string {
  const val = entity.claims?.P1128?.[0]?.mainsnak?.datavalue?.value as { amount?: string } | undefined;
  if (val?.amount) {
    const num = Math.abs(Math.round(Number(val.amount)));
    if (!Number.isNaN(num) && num > 0) {
      return `${num.toLocaleString()}+ Global`;
    }
  }
  return 'Global Company';
}

async function fetchWikidataEntities(ids: string[]): Promise<Record<string, WikidataEntity>> {
  if (ids.length === 0) return {};
  const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
    ids.join('|')
  )}&props=labels|descriptions|claims&languages=en&format=json&origin=*`;
  const resp = await fetch(url);
  if (!resp.ok) return {};
  const data = (await resp.json()) as { entities?: Record<string, WikidataEntity> };
  return data.entities ?? {};
}

async function geocodeFallback(query: string): Promise<{
  coordinates: [number, number];
  city: string;
  countryCode: string;
  address: string;
} | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=1&q=${encodeURIComponent(
      query
    )}`;
    const resp = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!resp.ok) return null;
    const rows = (await resp.json()) as NominatimPlace[];
    const first = rows[0];
    if (!first?.lat || !first?.lon) return null;
    const lat = Number(first.lat);
    const lng = Number(first.lon);
    if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
    return {
      coordinates: [lng, lat],
      city: first.address?.city || first.address?.town || first.address?.state || 'Global',
      countryCode: (first.address?.country_code || 'GL').toUpperCase(),
      address: first.display_name || query,
    };
  } catch {
    return null;
  }
}

/**
 * Queries Wikidata + OpenStreetMap Nominatim live for ANY company in the world,
 * returning basic company details, official website, careers/apply link, and coordinates.
 */
export async function searchGlobalCompanies(query: string): Promise<CompanyRecord[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  try {
    const searchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
      trimmed
    )}&language=en&limit=6&type=item&format=json&origin=*`;
    const resp = await fetch(searchUrl);
    if (!resp.ok) return [];
    const data = (await resp.json()) as { search?: WikidataSearchItem[] };
    const candidates = (data.search ?? []).filter((item) => {
      const desc = (item.description ?? '').toLowerCase();
      // Prefer companies / corporations / organizations / brands
      return (
        !desc ||
        /company|corporation|enterprise|firm|bank|multinational|manufacturer|software|technology|startup|conglomerate|organization|group|provider|retailer|consult|pharma|airline|automotive|studio|agency/.test(
          desc
        )
      );
    });

    const topIds = candidates.slice(0, 5).map((c) => c.id);
    if (topIds.length === 0) return [];

    const entities = await fetchWikidataEntities(topIds);

    // Collect HQ entity IDs (P159) so we can resolve HQ coordinates in one batch
    const hqIds = Array.from(
      new Set(
        topIds
          .map((id) => entities[id])
          .filter(Boolean)
          .map((ent) => extractEntityIdClaim(ent, 'P159'))
          .filter((x): x is string => Boolean(x))
      )
    );
    const hqEntities = await fetchWikidataEntities(hqIds);

    const results: CompanyRecord[] = [];
    for (const id of topIds) {
      const ent = entities[id];
      if (!ent) continue;

      const name = ent.labels?.en?.value?.trim();
      if (!name) continue;
      const desc = ent.descriptions?.en?.value?.trim() || 'Global company profile verified via Wikidata.';
      const websiteUrl = extractStringClaim(ent, 'P856');
      const hqId = extractEntityIdClaim(ent, 'P159');
      const hqEnt = hqId ? hqEntities[hqId] : undefined;

      let coords = extractCoordClaim(ent) ?? (hqEnt ? extractCoordClaim(hqEnt) : undefined);
      let city = hqEnt?.labels?.en?.value || 'Global';
      let countryCode = 'GL';
      let address = `${name} Headquarters, ${city}`;

      // If no coordinates on Wikidata entity/HQ, try Nominatim for the top match
      if (!coords && results.length === 0) {
        const geo = await geocodeFallback(`${name} headquarters`);
        if (geo) {
          coords = geo.coordinates;
          city = geo.city;
          countryCode = geo.countryCode;
          address = geo.address;
        }
      }

      // Skip entries without either a website or coordinates
      if (!websiteUrl && !coords) continue;

      const finalCoords: [number, number] = coords ?? [78.38, 17.44];
      const sector = inferSector(name, desc);
      const careersUrl = deriveCareersUrl(name, websiteUrl);

      results.push({
        id: `global-${id.toLowerCase()}`,
        name,
        shortCode: makeShortCode(name),
        sector,
        industry: desc.length > 52 ? `${desc.slice(0, 49)}...` : desc,
        city,
        hub: `${city} HQ`,
        address,
        coordinates: finalCoords,
        headcountIndia: extractEmployeesClaim(ent),
        tier: 'Global Directory',
        hiringMomentum: 'Selective',
        websiteUrl,
        careersUrl,
        countryCode,
        directorySource: 'wikidata_live',
        isGlobalLookup: true,
        tagline: desc,
        fresherRoles: [],
        experiencedRoles: [],
        internships: [],
        hackathons: [],
        layoffAlerts: [],
      });
    }

    return results;
  } catch {
    return [];
  }
}

export function companyRecordToPin(company: CompanyRecord): CompanyPin {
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
    fresherOpenings: company.fresherRoles.reduce((s, r) => s + r.openings, 0),
    fresherRoleCount: company.fresherRoles.length,
    experiencedCount: company.experiencedRoles?.length ?? 0,
    internshipCount: company.internships.length,
    hackathonCount: company.hackathons.length,
    layoffCount: company.layoffAlerts.length,
  };
}

/**
 * Permanently caches a live-discovered worldwide company (and any auto-detected
 * ATS provider/slug) into Supabase via the SECURITY DEFINER `cache_global_company` RPC.
 */
export async function cacheGlobalCompany(
  company: CompanyRecord,
  atsOverride?: { provider?: string; slug?: string }
): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase || !company.id.startsWith('global-')) {
    return false;
  }

  try {
    const { data, error } = await supabase.rpc('cache_global_company', {
      p_id: company.id,
      p_name: company.name,
      p_short_code: company.shortCode,
      p_sector: company.sector,
      p_industry: company.industry,
      p_city: company.city,
      p_hub: company.hub,
      p_address: company.address,
      p_lng: company.coordinates[0],
      p_lat: company.coordinates[1],
      p_headcount: company.headcountIndia,
      p_website_url: company.websiteUrl ?? '',
      p_careers_url: company.careersUrl,
      p_country_code: company.countryCode ?? 'GL',
      p_tagline: company.tagline,
      p_ats_provider: atsOverride?.provider ?? null,
      p_ats_slug: atsOverride?.slug ?? null,
    });

    if (error) {
      console.warn('[HireRadar] cache_global_company RPC unavailable:', error.message);
      return false;
    }
    return Boolean(data);
  } catch {
    return false;
  }
}
