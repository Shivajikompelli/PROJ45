import type { CompanyRecord, FresherRole, InternshipRole } from '../types/company';

export interface LiveJobCheckResult {
  provider: 'greenhouse' | 'lever' | 'ashby' | 'none';
  slug?: string;
  fresherRoles: FresherRole[];
  experiencedRoles: FresherRole[];
  internships: InternshipRole[];
  totalFound: number;
  checkedAt: string;
}

const INTERN_RE = /\b(intern|internship|co-op|summer analyst|winter intern|apprentice)\b/i;
const FRESHER_RE =
  /\b(fresher|graduate|new grad|entry[- ]level|campus|trainee|junior|jr\.?|sde[- ]?1|sde[- ]?i|software engineer i\b|associate software|walk[- ]?in)\b/i;

function candidateSlugs(company: CompanyRecord): string[] {
  const slugs = new Set<string>();
  const cleanName = company.name
    .toLowerCase()
    .replace(/\b(inc|ltd|limited|llc|corp|corporation|pvt|private|plc|technologies|technology|india|group|holdings|global)\b/g, '')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
  if (cleanName.length >= 2) slugs.add(cleanName);

  const hyphenName = company.name
    .toLowerCase()
    .replace(/\b(inc|ltd|limited|llc|corp|corporation|pvt|private|plc)\b/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  if (hyphenName.length >= 2) slugs.add(hyphenName);

  if (company.websiteUrl) {
    try {
      const host = new URL(
        company.websiteUrl.startsWith('http') ? company.websiteUrl : `https://${company.websiteUrl}`
      ).hostname.replace(/^www\./, '');
      const domainRoot = host.split('.')[0];
      if (domainRoot && domainRoot.length >= 2) slugs.add(domainRoot.toLowerCase());
    } catch {
      // ignore invalid URL
    }
  }

  return Array.from(slugs).slice(0, 3);
}

function classifyAndBucket(
  rawJobs: Array<{
    id: string;
    title: string;
    location: string;
    applyUrl: string;
    department?: string;
    updatedAt?: string;
  }>,
  providerLabel: string
): Omit<LiveJobCheckResult, 'provider' | 'checkedAt'> {
  const fresherRoles: FresherRole[] = [];
  const experiencedRoles: FresherRole[] = [];
  const internships: InternshipRole[] = [];

  for (const job of rawJobs.slice(0, 40)) {
    const title = job.title.trim();
    const loc = job.location.trim() || 'Global / Remote';
    const mode: 'Onsite' | 'Hybrid' | 'Remote' = /remote/i.test(loc)
      ? 'Remote'
      : /hybrid/i.test(loc)
        ? 'Hybrid'
        : 'Onsite';
    const skills = [loc.split(',')[0].slice(0, 22), job.department?.slice(0, 22), providerLabel].filter(
      (x): x is string => Boolean(x && x.trim())
    );

    if (INTERN_RE.test(title)) {
      internships.push({
        id: job.id,
        title,
        stipendMonthly: 'Live Opening',
        duration: 'Internship',
        ppoChance: 'Performance-based',
        skills,
        postedAgo: 'Live',
        applyUrl: job.applyUrl,
        sourceTier: 'ATS_DIRECT',
        sourceList: ['ATS_DIRECT'],
      });
    } else if (FRESHER_RE.test(title)) {
      fresherRoles.push({
        id: job.id,
        title,
        ctcLpa: 'Entry / Fresher',
        batch: '2025 / 2026',
        mode,
        skills,
        openings: 1,
        postedAgo: 'Live',
        applyUrl: job.applyUrl,
        sourceTier: 'ATS_DIRECT',
        sourceList: ['ATS_DIRECT'],
      });
    } else {
      experiencedRoles.push({
        id: job.id,
        title,
        ctcLpa: 'Experienced',
        batch: `Live (${providerLabel})`,
        mode,
        skills,
        openings: 1,
        postedAgo: 'Live',
        applyUrl: job.applyUrl,
        sourceTier: 'ATS_DIRECT',
        sourceList: ['ATS_DIRECT'],
      });
    }
  }

  return {
    fresherRoles,
    experiencedRoles,
    internships,
    totalFound: rawJobs.length,
  };
}

async function tryGreenhouse(slug: string): Promise<LiveJobCheckResult | null> {
  try {
    const resp = await fetch(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs`);
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      jobs?: Array<{
        id: number;
        title: string;
        absolute_url: string;
        location?: { name?: string };
        departments?: Array<{ name?: string }>;
      }>;
    };
    const jobs = data.jobs ?? [];
    if (jobs.length === 0) return null;

    const bucketed = classifyAndBucket(
      jobs.map((j) => ({
        id: `gh-live-${j.id}`,
        title: j.title,
        location: j.location?.name ?? 'Global',
        applyUrl: j.absolute_url,
        department: j.departments?.[0]?.name,
      })),
      'Greenhouse'
    );
    return {
      provider: 'greenhouse',
      slug,
      ...bucketed,
      checkedAt: new Date().toLocaleTimeString(),
    };
  } catch {
    return null;
  }
}

async function tryLever(slug: string): Promise<LiveJobCheckResult | null> {
  try {
    const resp = await fetch(`https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`);
    if (!resp.ok) return null;
    const jobs = (await resp.json()) as Array<{
      id: string;
      text: string;
      hostedUrl: string;
      categories?: { location?: string; team?: string };
    }>;
    if (!Array.isArray(jobs) || jobs.length === 0) return null;

    const bucketed = classifyAndBucket(
      jobs.map((j) => ({
        id: `lv-live-${j.id}`,
        title: j.text,
        location: j.categories?.location ?? 'Global',
        applyUrl: j.hostedUrl,
        department: j.categories?.team,
      })),
      'Lever'
    );
    return {
      provider: 'lever',
      slug,
      ...bucketed,
      checkedAt: new Date().toLocaleTimeString(),
    };
  } catch {
    return null;
  }
}

async function tryAshby(slug: string): Promise<LiveJobCheckResult | null> {
  try {
    const resp = await fetch(
      `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}`
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      jobs?: Array<{
        id: string;
        title: string;
        jobUrl: string;
        location?: string;
        department?: string;
      }>;
    };
    const jobs = data.jobs ?? [];
    if (jobs.length === 0) return null;

    const bucketed = classifyAndBucket(
      jobs.map((j) => ({
        id: `ash-live-${j.id}`,
        title: j.title,
        location: j.location ?? 'Global',
        applyUrl: j.jobUrl,
        department: j.department,
      })),
      'Ashby'
    );
    return {
      provider: 'ashby',
      slug,
      ...bucketed,
      checkedAt: new Date().toLocaleTimeString(),
    };
  } catch {
    return null;
  }
}

/**
 * Checks public official ATS boards (Greenhouse, Lever, Ashby) live in real time
 * for ANY company in the world to surface open roles and direct official apply links.
 */
export async function checkLiveAtsJobs(company: CompanyRecord): Promise<LiveJobCheckResult> {
  const slugs = candidateSlugs(company);
  for (const slug of slugs) {
    const [gh, lv, ash] = await Promise.all([tryGreenhouse(slug), tryLever(slug), tryAshby(slug)]);
    if (gh) return gh;
    if (lv) return lv;
    if (ash) return ash;
  }

  return {
    provider: 'none',
    fresherRoles: [],
    experiencedRoles: [],
    internships: [],
    totalFound: 0,
    checkedAt: new Date().toLocaleTimeString(),
  };
}
