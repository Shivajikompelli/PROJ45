import fs from 'node:fs';
import path from 'node:path';

const SITE_URL = (process.env.VITE_SITE_URL || 'https://www.hireradar.site').replace(/\/+$/, '');

interface CityMeta {
  slug: string;
  displayName: string;
  dbCity: string;
  region: string;
  corridors: string;
  description: string;
}

const CITY_META: Record<string, CityMeta> = {
  hyderabad: {
    slug: 'hyderabad',
    displayName: 'Hyderabad',
    dbCity: 'Hyderabad',
    region: 'Telangana',
    corridors: 'HITEC City, Gachibowli, Financial District, Madhapur, Balanagar IDA',
    description:
      'Live fresher jobs, internships, and verified company openings across Hyderabad IT and Non-IT hubs including HITEC City, Gachibowli, and Madhapur.',
  },
  bengaluru: {
    slug: 'bengaluru',
    displayName: 'Bengaluru',
    dbCity: 'Bengaluru',
    region: 'Karnataka',
    corridors: 'Outer Ring Road (ORR), Whitefield, Electronic City, Manyata Tech Park',
    description:
      'Explore live fresher, internship, and engineering openings across Bengaluru product companies, GCCs, and startups.',
  },
  pune: {
    slug: 'pune',
    displayName: 'Pune',
    dbCity: 'Pune',
    region: 'Maharashtra',
    corridors: 'Hinjewadi Phase 1–3, Magarpatta, Kharadi EON IT Park, Baner',
    description:
      'Discover live fresher, campus, and lateral hiring across Pune IT, automotive, and core engineering employers.',
  },
  chennai: {
    slug: 'chennai',
    displayName: 'Chennai',
    dbCity: 'Chennai',
    region: 'Tamil Nadu',
    corridors: 'OMR IT Corridor, Tidel Park, DLF IT Park, Guindy, Ambattur',
    description:
      'Track live SaaS, IT services, fintech, and core manufacturing hiring across Chennai.',
  },
  'delhi-ncr': {
    slug: 'delhi-ncr',
    displayName: 'Delhi NCR',
    dbCity: 'NCR',
    region: 'Haryana',
    corridors: 'Gurugram Cyber City, Noida Sector 62/125, Aerocity, Golf Course Road',
    description:
      'Browse live fresher, internship, and experienced roles across Gurugram, Noida, and New Delhi.',
  },
  mumbai: {
    slug: 'mumbai',
    displayName: 'Mumbai',
    dbCity: 'Mumbai',
    region: 'Maharashtra',
    corridors: 'BKC, Powai, Lower Parel, Andheri, Navi Mumbai, Thane',
    description:
      'Explore live fresher jobs, internships, and tech/finance openings across Mumbai and Navi Mumbai employers.',
  },
};

let cachedTemplate: string | null = null;

function getHtmlTemplate(): string {
  if (cachedTemplate) return cachedTemplate;
  const candidates = [
    path.join(process.cwd(), 'dist', 'index.html'),
    path.join(process.cwd(), 'index.html'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      cachedTemplate = fs.readFileSync(p, 'utf8');
      return cachedTemplate;
    }
  }
  return '<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>HireRadar</title><meta name="description" content="HireRadar"><link rel="canonical" href="https://www.hireradar.site/"></head><body><div id="root"></div></body></html>';
}

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSupabaseConfig(): { url: string; key: string } | null {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
  if (!url || !key) return null;
  return { url, key };
}

async function supabaseGet<T>(queryPath: string): Promise<{ data: T | null; count: number | null }> {
  const cfg = getSupabaseConfig();
  if (!cfg) return { data: null, count: null };

  const headers: Record<string, string> = {
    apikey: cfg.key,
    Prefer: 'count=exact',
  };
  if (cfg.key.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${cfg.key}`;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const resp = await fetch(`${cfg.url}/rest/v1/${queryPath}`, {
      headers,
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) return { data: null, count: null };
    const contentRange = resp.headers.get('content-range');
    let count: number | null = null;
    if (contentRange && contentRange.includes('/')) {
      const parsed = Number.parseInt(contentRange.split('/')[1], 10);
      if (!Number.isNaN(parsed)) count = parsed;
    }
    const data = (await resp.json()) as T;
    return { data, count };
  } catch {
    return { data: null, count: null };
  }
}

function injectHeadAndRoot(
  template: string,
  opts: {
    title: string;
    description: string;
    canonical: string;
    robots?: string;
    jsonLd?: Record<string, unknown> | null;
    bodyHtml: string;
  }
): string {
  const safeTitle = escapeHtml(opts.title);
  const safeDesc = escapeHtml(opts.description);
  const safeCanonical = escapeHtml(opts.canonical);

  let html = template
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[\s\S]*?"\s*\/?>/i,
      `<meta name="description" content="${safeDesc}" />`
    )
    .replace(
      /<link\s+rel="canonical"\s+href="[\s\S]*?"\s*\/?>/i,
      `<link rel="canonical" href="${safeCanonical}" />`
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[\s\S]*?"\s*\/?>/i,
      `<meta property="og:url" content="${safeCanonical}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[\s\S]*?"\s*\/?>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[\s\S]*?"\s*\/?>/i,
      `<meta property="og:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[\s\S]*?"\s*\/?>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[\s\S]*?"\s*\/?>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`
    );

  if (opts.robots) {
    html = html.replace(
      /<meta\s+name="robots"\s+content="[\s\S]*?"\s*\/?>/i,
      `<meta name="robots" content="${escapeHtml(opts.robots)}" />`
    );
  }

  if (opts.jsonLd) {
    const ldScript = `<script type="application/ld+json">${JSON.stringify(opts.jsonLd).replace(/</g, '\\u003c')}</script>`;
    html = html.replace('</head>', `  ${ldScript}\n  </head>`);
  }

  html = html.replace('<div id="root"></div>', `<div id="root">${opts.bodyHtml}</div>`);
  return html;
}

async function renderHomePage(template: string): Promise<{ status: number; html: string }> {
  const [compRes, jobsRes] = await Promise.all([
    supabaseGet<Array<{ id: string; name: string; city: string; hub: string; total_open_roles: number }>>(
      'companies?select=id,name,city,hub,total_open_roles&order=total_open_roles.desc&limit=12'
    ),
    supabaseGet<Array<{ id: string }>>('job_intakes?select=id&is_active=eq.true&limit=1'),
  ]);

  const totalCompanies = compRes.count ?? 3700;
  const totalOpenings = jobsRes.count ?? 7000;
  const topCompanies = compRes.data ?? [];
  const updatedDate = new Date().toISOString().slice(0, 10);

  const cityLinks = Object.values(CITY_META)
    .map(
      (c) =>
        `<li><a href="/jobs/${c.slug}"><strong>${escapeHtml(c.displayName)} Jobs</strong> — ${escapeHtml(c.corridors)}</a></li>`
    )
    .join('');

  const companyItems = topCompanies
    .map(
      (c) =>
        `<li><a href="/company/${encodeURIComponent(c.id)}">${escapeHtml(c.name)}</a> (${escapeHtml(c.city)} · ${c.total_open_roles || 0} open roles)</li>`
    )
    .join('');

  const bodyHtml = `
    <div style="max-width:960px;margin:0 auto;padding:32px 20px;font-family:system-ui,-apple-system,sans-serif;color:#0f172a;">
      <header style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:16px;">
        <strong>HireRadar</strong>
        <nav><a href="/map" style="margin-right:16px;">Interactive Map</a><a href="/jobs/hyderabad">Hyderabad Jobs</a></nav>
      </header>
      <main style="padding:32px 0;">
        <h1>HireRadar — Live Fresher Jobs, Internships &amp; Company Hiring Map in India</h1>
        <p>Explore ${totalCompanies.toLocaleString('en-IN')}+ IT and Non-IT employers and ${totalOpenings.toLocaleString('en-IN')}+ active openings across Hyderabad, Bengaluru, Pune, Chennai, Delhi NCR, and Mumbai with direct company career portal links.</p>
        <p><a href="/map">Open Interactive Hiring Map</a> · Updated ${updatedDate}</p>
        <section style="margin-top:28px;">
          <h2>Browse Jobs by Indian Tech Hub</h2>
          <ul>${cityLinks}</ul>
        </section>
        ${companyItems ? `<section style="margin-top:28px;"><h2>Top Actively Hiring Companies</h2><ul>${companyItems}</ul></section>` : ''}
      </main>
      <footer style="border-top:1px solid #e2e8f0;padding-top:16px;font-size:13px;color:#475569;">
        <a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Service</a> · <a href="/sitemap.xml">Sitemap</a>
      </footer>
    </div>`;

  const html = injectHeadAndRoot(template, {
    title: 'HireRadar — Live Fresher Jobs, Internships & Global Company Hiring Map',
    description:
      'Explore IT & Non-IT companies on an interactive hiring map. Find live fresher jobs, internships, and direct company career portals in Hyderabad, Bengaluru, Pune, Chennai, Delhi NCR, and Mumbai.',
    canonical: `${SITE_URL}/`,
    bodyHtml,
  });

  return { status: 200, html };
}

async function renderCityPage(template: string, rawSlug: string): Promise<{ status: number; html: string }> {
  const slug = rawSlug.toLowerCase();
  const city = CITY_META[slug];
  if (!city) {
    return renderHomePage(template);
  }

  const compRes = await supabaseGet<
    Array<{
      id: string;
      name: string;
      hub: string;
      sector: string;
      fresher_count: number;
      intern_count: number;
      total_open_roles: number;
      updated_at?: string;
    }>
  >(
    `companies?select=id,name,hub,sector,fresher_count,intern_count,total_open_roles,updated_at&city=ilike.${encodeURIComponent(city.dbCity)}&order=total_open_roles.desc&limit=100`
  );

  const companies = compRes.data ?? [];
  const totalCompanies = compRes.count ?? companies.length;
  const totalOpenings = companies.reduce((sum, c) => sum + (c.total_open_roles || 0), 0);
  const fresherCount = companies.reduce((sum, c) => sum + (c.fresher_count || 0), 0);
  const internCount = companies.reduce((sum, c) => sum + (c.intern_count || 0), 0);

  let latestUpdate = new Date().toISOString().slice(0, 10);
  for (const c of companies) {
    if (c.updated_at && c.updated_at.slice(0, 10) > latestUpdate) {
      latestUpdate = c.updated_at.slice(0, 10);
    }
  }

  let openJobs: Array<{
    id: string;
    company_id: string;
    title: string;
    work_mode: string;
    compensation: string;
    intake_type: string;
    last_seen_at?: string;
  }> = [];

  if (companies.length > 0) {
    const topIds = companies.slice(0, 30).map((c) => c.id).join(',');
    const jobsRes = await supabaseGet<typeof openJobs>(
      `job_intakes?select=id,company_id,title,work_mode,compensation,intake_type,last_seen_at&is_active=eq.true&company_id=in.(${encodeURIComponent(topIds)})&limit=50`
    );
    openJobs = jobsRes.data ?? [];
    for (const j of openJobs) {
      if (j.last_seen_at && j.last_seen_at.slice(0, 10) > latestUpdate) {
        latestUpdate = j.last_seen_at.slice(0, 10);
      }
    }
  }

  const companyNameById = new Map(companies.map((c) => [c.id, c.name]));

  const topCompaniesHtml = companies
    .slice(0, 24)
    .map(
      (c) =>
        `<li><a href="/company/${encodeURIComponent(c.id)}"><strong>${escapeHtml(c.name)}</strong></a> — ${escapeHtml(c.hub)} (${escapeHtml(c.sector)}) · ${c.total_open_roles || 0} open roles</li>`
    )
    .join('');

  const jobsHtml = openJobs
    .map((j) => {
      const coName = companyNameById.get(j.company_id) || 'Employer';
      return `<tr><td><a href="/job/${encodeURIComponent(j.id)}">${escapeHtml(j.title)}</a></td><td>${escapeHtml(coName)}</td><td>${escapeHtml(j.work_mode)}</td><td>${escapeHtml(j.compensation)}</td></tr>`;
    })
    .join('');

  const bodyHtml = `
    <div style="max-width:960px;margin:0 auto;padding:32px 20px;font-family:system-ui,-apple-system,sans-serif;color:#0f172a;">
      <header style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:16px;">
        <a href="/"><strong>HireRadar</strong></a>
        <a href="/map?city=${encodeURIComponent(city.dbCity)}">View ${escapeHtml(city.displayName)} on Interactive Map</a>
      </header>
      <main style="padding:28px 0;">
        <h1>${escapeHtml(city.displayName)} Fresher Jobs, Internships &amp; Hiring Companies</h1>
        <p>${escapeHtml(city.description)}</p>
        <p><strong>Companies tracked:</strong> ${totalCompanies} · <strong>Active openings:</strong> ${totalOpenings} (${fresherCount} fresher, ${internCount} internships) · <strong>Last updated:</strong> ${escapeHtml(latestUpdate)}</p>
        <p><strong>Corridors:</strong> ${escapeHtml(city.corridors)}</p>
        ${topCompaniesHtml ? `<section style="margin-top:24px;"><h2>Top Companies Hiring in ${escapeHtml(city.displayName)}</h2><ul>${topCompaniesHtml}</ul></section>` : ''}
        ${jobsHtml ? `<section style="margin-top:24px;"><h2>Open Roles in ${escapeHtml(city.displayName)}</h2><table><thead><tr><th>Role</th><th>Company</th><th>Mode</th><th>Compensation</th></tr></thead><tbody>${jobsHtml}</tbody></table></section>` : ''}
      </main>
      <footer style="border-top:1px solid #e2e8f0;padding-top:16px;font-size:13px;color:#475569;">
        <a href="/">Home</a> · <a href="/map">Interactive Map</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a>
      </footer>
    </div>`;

  const html = injectHeadAndRoot(template, {
    title: `${city.displayName} Fresher Jobs, Internships & Hiring Companies | HireRadar`,
    description: `${city.description} Browse ${totalCompanies}+ companies and ${totalOpenings}+ openings in ${city.displayName}. Updated ${latestUpdate}.`,
    canonical: `${SITE_URL}/jobs/${city.slug}`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: `${city.displayName} Fresher Jobs & Hiring Companies — HireRadar`,
      description: city.description,
      url: `${SITE_URL}/jobs/${city.slug}`,
      dateModified: latestUpdate,
    },
    bodyHtml,
  });

  return { status: 200, html };
}

async function renderJobPage(template: string, rawJobId: string): Promise<{ status: number; html: string }> {
  const jobId = decodeURIComponent(rawJobId);
  const res = await supabaseGet<
    Array<{
      id: string;
      company_id: string;
      intake_type: string;
      title: string;
      compensation: string;
      work_mode: string;
      skills: string[] | null;
      posted_ago: string;
      posted_at?: string | null;
      created_at?: string | null;
      apply_url: string;
      source_tier?: string | null;
      is_active: boolean;
      companies: { id: string; name: string; city: string; hub: string; industry: string } | null;
    }>
  >(
    `job_intakes?select=id,company_id,intake_type,title,compensation,work_mode,skills,posted_ago,posted_at,created_at,apply_url,source_tier,is_active,companies!inner(id,name,city,hub,industry)&id=eq.${encodeURIComponent(jobId)}&limit=1`
  );

  const job = res.data?.[0];
  const canonical = `${SITE_URL}/job/${encodeURIComponent(jobId)}`;

  if (!job || !job.is_active) {
    const bodyHtml = `
      <div style="max-width:760px;margin:0 auto;padding:40px 20px;font-family:system-ui,-apple-system,sans-serif;">
        <h1>${job ? `${escapeHtml(job.title)} — Position Closed` : 'Job Listing Not Found'}</h1>
        <p>This job listing is no longer open. Explore active fresher and tech openings on <a href="/jobs/hyderabad">HireRadar</a> or <a href="/map">open the map</a>.</p>
      </div>`;
    const html = injectHeadAndRoot(template, {
      title: 'Job Closed or Not Found — HireRadar',
      description: 'This job opening is no longer accepting applications on HireRadar.',
      canonical,
      robots: 'noindex, follow',
      jsonLd: null,
      bodyHtml,
    });
    return { status: job ? 200 : 404, html };
  }

  const companyName = job.companies?.name || 'Employer';
  const cityName = job.companies?.city || 'India';
  const hubName = job.companies?.hub || cityName;
  const datePosted = (job.posted_at || job.created_at || new Date().toISOString()).slice(0, 10);
  const cleanSkills = (job.skills || []).filter(
    (s) => s && !/linkedin_guest|_guest/i.test(s)
  );
  const isRemote = (job.work_mode || '').toLowerCase() === 'remote';

  const jobPostingLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description: `<p>${companyName} is hiring for <strong>${job.title}</strong> (${job.work_mode}) in ${hubName}, ${cityName}. Compensation: ${job.compensation || 'Competitive'}.${cleanSkills.length ? ` Skills: ${cleanSkills.join(', ')}.` : ''}</p>`,
    identifier: {
      '@type': 'PropertyValue',
      name: companyName,
      value: job.id,
    },
    datePosted,
    employmentType: job.intake_type === 'internship' ? 'INTERN' : 'FULL_TIME',
    hiringOrganization: {
      '@type': 'Organization',
      name: companyName,
      sameAs: `${SITE_URL}/company/${encodeURIComponent(job.company_id)}`,
    },
    jobLocation: {
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        streetAddress: hubName,
        addressLocality: cityName,
        addressCountry: 'IN',
      },
    },
    directApply: job.source_tier === 'ATS_DIRECT' || job.source_tier === 'WORKDAY_PORTAL',
    url: canonical,
  };

  if (isRemote) {
    jobPostingLd.jobLocationType = 'TELECOMMUTE';
    jobPostingLd.applicantLocationRequirements = { '@type': 'Country', name: 'India' };
  }

  const bodyHtml = `
    <div style="max-width:760px;margin:0 auto;padding:32px 20px;font-family:system-ui,-apple-system,sans-serif;color:#0f172a;">
      <p><a href="/">HireRadar</a> / <a href="/jobs/${escapeHtml(cityName.toLowerCase())}">${escapeHtml(cityName)} Jobs</a></p>
      <h1>${escapeHtml(job.title)}</h1>
      <p><strong>${escapeHtml(companyName)}</strong> · ${escapeHtml(hubName)}, ${escapeHtml(cityName)} · ${escapeHtml(job.work_mode)} · ${escapeHtml(job.compensation)}</p>
      ${cleanSkills.length ? `<p><strong>Skills:</strong> ${escapeHtml(cleanSkills.join(', '))}</p>` : ''}
      <p><strong>Posted:</strong> ${escapeHtml(datePosted)}</p>
      <p><a href="${escapeHtml(job.apply_url)}" rel="noreferrer">Apply on Official Portal</a> · <a href="/map?company=${encodeURIComponent(job.company_id)}">View on HireRadar Map</a></p>
    </div>`;

  const html = injectHeadAndRoot(template, {
    title: `${job.title} at ${companyName} (${cityName}) — HireRadar`,
    description: `${companyName} is hiring for ${job.title} in ${hubName}, ${cityName} (${job.work_mode}). Apply directly via HireRadar.`,
    canonical,
    jsonLd: jobPostingLd,
    bodyHtml,
  });

  return { status: 200, html };
}

export async function renderSsrRoute(rawPath: string): Promise<{ status: number; html: string; cacheControl: string }> {
  const template = getHtmlTemplate();
  const cleanPath = (rawPath || '/').split('?')[0].replace(/\/+$/, '') || '/';

  const cityMatch = cleanPath.match(/^\/jobs\/([^/]+)$/i);
  if (cityMatch) {
    const out = await renderCityPage(template, cityMatch[1]);
    return {
      ...out,
      cacheControl: 'public, s-maxage=1800, stale-while-revalidate=3600',
    };
  }

  const jobMatch = cleanPath.match(/^\/job\/([^/]+)$/i);
  if (jobMatch) {
    const out = await renderJobPage(template, jobMatch[1]);
    return {
      ...out,
      cacheControl:
        out.status === 200 && !out.html.includes('noindex')
          ? 'public, s-maxage=1800, stale-while-revalidate=3600'
          : 'no-store',
    };
  }

  const home = await renderHomePage(template);
  return {
    ...home,
    cacheControl: 'public, s-maxage=1800, stale-while-revalidate=3600',
  };
}

export default async function handler(
  req: { url?: string; query?: Record<string, string | string[] | undefined> },
  res: {
    statusCode: number;
    setHeader: (name: string, value: string) => void;
    end: (body: string) => void;
  }
) {
  const rawParam = req.query?.path;
  const routePath =
    typeof rawParam === 'string'
      ? rawParam
      : Array.isArray(rawParam)
        ? rawParam[0] || '/'
        : req.url || '/';

  const { status, html, cacheControl } = await renderSsrRoute(routePath);
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', cacheControl);
  res.end(html);
}
