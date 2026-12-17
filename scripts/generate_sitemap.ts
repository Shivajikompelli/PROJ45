/**
 * Build-time SEO Sitemap & Robots generator for HireRadar.
 * Outputs `public/sitemap.xml` and `public/robots.txt` covering all active
 * city hubs, legal pages, and top tracked companies.
 *
 * Run: node --experimental-strip-types scripts/generate_sitemap.ts
 */

import fs from 'node:fs';
import path from 'node:path';

const SITE_URL = (
  process.env.VITE_SITE_URL || 'https://www.hireradar.site'
).replace(/\/+$/, '');

const CITY_SLUGS = ['hyderabad', 'bengaluru', 'pune', 'chennai', 'delhi-ncr'];

function extractCompanySlugs(): string[] {
  const slugs = new Set<string>();
  const root = process.cwd();

  // 1. Seed companies in src/data/companies.ts
  const seedFile = path.join(root, 'src', 'data', 'companies.ts');
  if (fs.existsSync(seedFile)) {
    const content = fs.readFileSync(seedFile, 'utf8');
    for (const m of content.matchAll(/id:\s*'([a-z0-9-]+)'/g)) {
      slugs.add(m[1]);
    }
  }

  // 2. Live synced companies from SQL exports (top 1,000 for broad organic search reach)
  const MAX_COMPANIES = 1000;
  const sqlSources = [
    path.join(root, 'supabase', 'live_hyderabad_sync.sql'),
    path.join(root, 'supabase', 'global_directory_sync.sql'),
  ];
  for (const sqlPath of sqlSources) {
    if (!fs.existsSync(sqlPath)) continue;
    const content = fs.readFileSync(sqlPath, 'utf8');
    for (const m of content.matchAll(
      /insert into public\.companies .*?values \('([a-z0-9-]+)'/g
    )) {
      slugs.add(m[1]);
      if (slugs.size >= MAX_COMPANIES) break;
    }
    if (slugs.size >= MAX_COMPANIES) break;
  }

  return Array.from(slugs).sort();
}

function buildSitemapXml(todayIso: string, companySlugs: string[]): string {
  const urls: Array<{ loc: string; changefreq: string; priority: string }> = [
    { loc: `${SITE_URL}/`, changefreq: 'daily', priority: '1.0' },
    { loc: `${SITE_URL}/map`, changefreq: 'daily', priority: '0.95' },
    ...CITY_SLUGS.map((slug) => ({
      loc: `${SITE_URL}/jobs/${slug}`,
      changefreq: 'daily',
      priority: '0.9',
    })),
    ...companySlugs.map((slug) => ({
      loc: `${SITE_URL}/company/${encodeURIComponent(slug)}`,
      changefreq: 'weekly',
      priority: '0.7',
    })),
    { loc: `${SITE_URL}/privacy`, changefreq: 'monthly', priority: '0.3' },
    { loc: `${SITE_URL}/terms`, changefreq: 'monthly', priority: '0.3' },
  ];

  const entries = urls
    .map(
      (u) =>
        `  <url>\n` +
        `    <loc>${u.loc}</loc>\n` +
        `    <lastmod>${todayIso}</lastmod>\n` +
        `    <changefreq>${u.changefreq}</changefreq>\n` +
        `    <priority>${u.priority}</priority>\n` +
        `  </url>`
    )
    .join('\n');

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `${entries}\n` +
    `</urlset>\n`
  );
}

function buildRobotsTxt(): string {
  return [
    'User-agent: *',
    'Allow: /',
    '',
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    '',
  ].join('\n');
}

function main(): void {
  const publicDir = path.join(process.cwd(), 'public');
  fs.mkdirSync(publicDir, { recursive: true });

  const today = new Date().toISOString().slice(0, 10);
  const companySlugs = extractCompanySlugs();

  const sitemapPath = path.join(publicDir, 'sitemap.xml');
  const robotsPath = path.join(publicDir, 'robots.txt');

  fs.writeFileSync(sitemapPath, buildSitemapXml(today, companySlugs), 'utf8');
  fs.writeFileSync(robotsPath, buildRobotsTxt(), 'utf8');

  const totalUrls = 1 + CITY_SLUGS.length + companySlugs.length + 2;
  console.log(
    `[HireRadar SEO] Generated public/sitemap.xml (${totalUrls} URLs: ${CITY_SLUGS.length} city hubs, ${companySlugs.length} companies, 2 legal pages) & public/robots.txt`
  );
}

main();
