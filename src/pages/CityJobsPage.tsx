import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  ExternalLink,
  GraduationCap,
  MapPin,
  Radar,
  ShieldCheck,
} from 'lucide-react';
import { SEED_COMPANIES } from '../data/companies';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { CityKey } from '../types/company';

interface CityJobRow {
  id: string;
  companyId: string;
  companyName: string;
  hub: string;
  sector: string;
  title: string;
  intakeType: string;
  compensation: string;
  workMode: string;
  applyUrl: string;
  postedAgo: string;
}

interface CityHubMeta {
  slug: string;
  cityKey: CityKey;
  displayName: string;
  dbCity: string;
  corridors: string;
  description: string;
}

export const SEO_CITY_HUBS: CityHubMeta[] = [
  {
    slug: 'hyderabad',
    cityKey: 'Hyderabad',
    displayName: 'Hyderabad',
    dbCity: 'Hyderabad',
    corridors: 'HITEC City, Gachibowli, Financial District, Madhapur, Balanagar IDA',
    description:
      'Live fresher jobs, internships, walk-in drives, and verified company portals across Hyderabad IT and Non-IT hubs.',
  },
  {
    slug: 'bengaluru',
    cityKey: 'Bengaluru',
    displayName: 'Bengaluru',
    dbCity: 'Bengaluru',
    corridors: 'Outer Ring Road (ORR), Whitefield, Electronic City, Manyata Tech Park',
    description:
      'Explore active engineering, fresher, and internship openings across Bengaluru product giants, GCCs, and startups.',
  },
  {
    slug: 'pune',
    cityKey: 'Pune',
    displayName: 'Pune',
    dbCity: 'Pune',
    corridors: 'Hinjewadi Phase 1–3, Magarpatta, Kharadi EON IT Park, Baner',
    description:
      'Discover live fresher, campus, and lateral hiring across Pune IT, automotive, and core engineering employers.',
  },
  {
    slug: 'chennai',
    cityKey: 'Chennai',
    displayName: 'Chennai',
    dbCity: 'Chennai',
    corridors: 'OMR IT Corridor, Tidel Park, DLF IT Park, Guindy, Ambattur',
    description:
      'Track live SaaS, IT services, fintech, and core manufacturing hiring across Chennai.',
  },
  {
    slug: 'delhi-ncr',
    cityKey: 'NCR',
    displayName: 'Delhi NCR',
    dbCity: 'NCR',
    corridors: 'Gurugram Cyber City, Noida Sector 62/125, Aerocity, Golf Course Road',
    description:
      'Browse verified fresher, internship, and experienced roles across Gurugram, Noida, and New Delhi.',
  },
];

interface CityJobsPageProps {
  citySlug: string;
  onNavigate: (path: string) => void;
}

export function CityJobsPage({ citySlug, onNavigate }: CityJobsPageProps) {
  const hub =
    SEO_CITY_HUBS.find((c) => c.slug === citySlug.toLowerCase()) ?? SEO_CITY_HUBS[0];

  const [companyCount, setCompanyCount] = useState(0);
  const [fresherCount, setFresherCount] = useState(0);
  const [internCount, setInternCount] = useState(0);
  const [jobs, setJobs] = useState<CityJobRow[]>([]);
  const [topCompanies, setTopCompanies] = useState<
    Array<{ id: string; name: string; hub: string; sector: string; totalRoles: number }>
  >([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadCityData() {
      setIsLoading(true);
      if (isSupabaseConfigured && supabase) {
        try {
          const { data: cos } = await supabase
            .from('companies')
            .select('id, name, hub, sector, fresher_count, intern_count, total_open_roles')
            .ilike('city', hub.dbCity)
            .order('total_open_roles', { ascending: false })
            .limit(120);

          if (!cancelled && cos && cos.length > 0) {
            const coIds = cos.map((c) => c.id);
            const coMap = new Map(cos.map((c) => [c.id, c]));
            setCompanyCount(cos.length);
            setFresherCount(cos.reduce((s, c) => s + (c.fresher_count ?? 0), 0));
            setInternCount(cos.reduce((s, c) => s + (c.intern_count ?? 0), 0));
            setTopCompanies(
              cos.slice(0, 12).map((c) => ({
                id: c.id,
                name: c.name,
                hub: c.hub,
                sector: c.sector,
                totalRoles: c.total_open_roles ?? 0,
              }))
            );

            const { data: intakes } = await supabase
              .from('job_intakes')
              .select('id, company_id, title, intake_type, compensation, work_mode, apply_url, posted_ago')
              .in('company_id', coIds.slice(0, 60))
              .eq('is_active', true)
              .limit(60);

            if (!cancelled && intakes) {
              setJobs(
                intakes.map((j) => {
                  const co = coMap.get(j.company_id);
                  return {
                    id: j.id,
                    companyId: j.company_id,
                    companyName: co?.name ?? j.company_id,
                    hub: co?.hub ?? hub.displayName,
                    sector: co?.sector ?? 'IT',
                    title: j.title,
                    intakeType: j.intake_type,
                    compensation: j.compensation,
                    workMode: j.work_mode,
                    applyUrl: j.apply_url,
                    postedAgo: j.posted_ago,
                  };
                })
              );
              setIsLoading(false);
              return;
            }
          }
        } catch {
          // fallback to local seed below
        }
      }

      // Fallback to local seed data when Supabase is unconfigured
      const matching = SEED_COMPANIES.filter(
        (c) => c.city.toLowerCase() === hub.dbCity.toLowerCase()
      );
      const list = matching.length > 0 ? matching : SEED_COMPANIES.slice(0, 10);
      if (!cancelled) {
        setCompanyCount(list.length);
        setFresherCount(list.reduce((s, c) => s + c.fresherRoles.length, 0));
        setInternCount(list.reduce((s, c) => s + c.internships.length, 0));
        setTopCompanies(
          list.slice(0, 12).map((c) => ({
            id: c.id,
            name: c.name,
            hub: c.hub,
            sector: c.sector,
            totalRoles: c.fresherRoles.length + c.internships.length,
          }))
        );
        const flat: CityJobRow[] = list.flatMap((c) => [
          ...c.fresherRoles.map((r) => ({
            id: r.id,
            companyId: c.id,
            companyName: c.name,
            hub: c.hub,
            sector: c.sector,
            title: r.title,
            intakeType: 'fresher',
            compensation: r.ctcLpa,
            workMode: r.mode,
            applyUrl: r.applyUrl,
            postedAgo: r.postedAgo,
          })),
          ...c.internships.map((i) => ({
            id: i.id,
            companyId: c.id,
            companyName: c.name,
            hub: c.hub,
            sector: c.sector,
            title: i.title,
            intakeType: 'internship',
            compensation: i.stipendMonthly,
            workMode: 'Hybrid',
            applyUrl: i.applyUrl,
            postedAgo: i.postedAgo,
          })),
        ]);
        setJobs(flat.slice(0, 50));
        setIsLoading(false);
      }
    }

    void loadCityData();
    return () => {
      cancelled = true;
    };
  }, [hub]);

  // Dynamic <title>, meta description, canonical & Google-compliant JobPosting JSON-LD schema
  const jsonLd = useMemo(() => {
    const regionBySlug: Record<string, { region: string; postalCode: string }> = {
      hyderabad: { region: 'Telangana', postalCode: '500081' },
      bengaluru: { region: 'Karnataka', postalCode: '560103' },
      pune: { region: 'Maharashtra', postalCode: '411057' },
      chennai: { region: 'Tamil Nadu', postalCode: '600113' },
      'delhi-ncr': { region: 'Haryana', postalCode: '122002' },
    };
    const locMeta = regionBySlug[hub.slug] ?? { region: 'India', postalCode: '500081' };
    const now = new Date();
    const datePosted = now.toISOString().slice(0, 10);
    const validThroughDate = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    return {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: `${hub.displayName} Fresher, Internship & Tech Jobs — HireRadar`,
      description: hub.description,
      numberOfItems: jobs.length,
      itemListElement: jobs.slice(0, 20).map((j, idx) => {
        const isRemote = j.workMode.toLowerCase() === 'remote';
        const jobPosting: Record<string, unknown> = {
          '@type': 'JobPosting',
          title: j.title,
          description: `<p>${j.companyName} is hiring for <strong>${j.title}</strong> (${j.intakeType.replace('_', ' ')} · ${j.workMode}) in ${j.hub}, ${hub.displayName}. Compensation: ${j.compensation || 'Competitive'}. Apply directly on the official ${j.companyName} career portal via HireRadar.</p>`,
          identifier: {
            '@type': 'PropertyValue',
            name: j.companyName,
            value: j.id,
          },
          datePosted,
          validThrough: `${validThroughDate}T23:59:59+05:30`,
          employmentType: j.intakeType === 'internship' ? 'INTERN' : 'FULL_TIME',
          hiringOrganization: {
            '@type': 'Organization',
            name: j.companyName,
            sameAs: `https://www.hireradar.site/company/${encodeURIComponent(j.companyId)}`,
          },
          jobLocation: {
            '@type': 'Place',
            address: {
              '@type': 'PostalAddress',
              streetAddress: j.hub || hub.displayName,
              addressLocality: hub.displayName,
              addressRegion: locMeta.region,
              postalCode: locMeta.postalCode,
              addressCountry: 'IN',
            },
          },
          directApply: true,
          url: j.applyUrl || `https://www.hireradar.site/company/${encodeURIComponent(j.companyId)}`,
        };

        if (isRemote) {
          jobPosting.jobLocationType = 'TELECOMMUTE';
          jobPosting.applicantLocationRequirements = {
            '@type': 'Country',
            name: 'India',
          };
        }

        return {
          '@type': 'ListItem',
          position: idx + 1,
          item: jobPosting,
        };
      }),
    };
  }, [hub, jobs]);

  useEffect(() => {
    document.title = `${hub.displayName} Jobs, Fresher Roles & Internships | HireRadar`;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', hub.description);
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      canonical.setAttribute('href', `https://www.hireradar.site/jobs/${hub.slug}`);
    }
  }, [hub]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Sticky Top Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2 text-left cursor-pointer"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Radar className="h-4 w-4" />
            </div>
            <div>
              <span className="block text-sm font-extrabold leading-none">HireRadar</span>
              <span className="text-[11px] font-medium text-slate-500">Global Hiring Map</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate(`/?city=${encodeURIComponent(hub.cityKey)}`)}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-800 transition-colors cursor-pointer"
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>View on Interactive Map</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 space-y-8">
        {/* City Hub Navigation */}
        <nav aria-label="City hubs" className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Map
          </button>
          {SEO_CITY_HUBS.map((c) => (
            <button
              key={c.slug}
              type="button"
              onClick={() => onNavigate(`/jobs/${c.slug}`)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                c.slug === hub.slug
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              {c.displayName}
            </button>
          ))}
        </nav>

        {/* Hero & KPI Summary */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                Verified Career Portals &amp; Live ATS Sync
              </span>
              <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                {hub.displayName} Fresher Jobs, Internships &amp; Hiring Companies
              </h1>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">{hub.description}</p>
              <p className="mt-1.5 text-xs text-slate-500">
                <strong>Key Hiring Corridors:</strong> {hub.corridors}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate(`/?city=${encodeURIComponent(hub.cityKey)}`)}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-xs font-bold text-white shadow-sm hover:bg-slate-800 cursor-pointer"
            >
              <MapPin className="h-4 w-4 text-sky-400" />
              <span>View {hub.displayName} on Interactive Map</span>
            </button>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <Building2 className="h-4 w-4 text-blue-700" />
                Tracked Companies
              </div>
              <div className="mt-1.5 font-mono-data text-2xl font-extrabold text-slate-900">
                {companyCount}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <Briefcase className="h-4 w-4 text-emerald-700" />
                Fresher &amp; Walk-In Roles
              </div>
              <div className="mt-1.5 font-mono-data text-2xl font-extrabold text-emerald-700">
                {fresherCount}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <GraduationCap className="h-4 w-4 text-sky-700" />
                Active Internships
              </div>
              <div className="mt-1.5 font-mono-data text-2xl font-extrabold text-sky-700">
                {internCount}
              </div>
            </div>
          </div>
        </section>

        {/* Top Employers Directory Links */}
        {topCompanies.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-base font-extrabold text-slate-900">
              Top Hiring Companies in {hub.displayName}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {topCompanies.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onNavigate(`/company/${encodeURIComponent(c.id)}`)}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 text-left hover:border-blue-300 hover:shadow-xs transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-bold text-slate-900">{c.name}</span>
                    <span className="rounded-md bg-blue-50 px-2 py-0.5 font-mono-data text-[10px] font-bold text-blue-700">
                      {c.totalRoles} roles
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs text-slate-500">
                    {c.hub} · {c.sector}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Structured HTML Job Table */}
        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
          <div className="border-b border-slate-200 px-5 py-4 flex items-center justify-between">
            <h2 className="text-base font-extrabold text-slate-900">
              Live Open Roles in {hub.displayName} ({jobs.length})
            </h2>
            {isLoading && <span className="text-xs text-slate-400">Loading live jobs...</span>}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Role Title</th>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">Track</th>
                  <th className="px-4 py-3">Compensation</th>
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-5 py-3 text-right">Apply</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {jobs.map((job) => (
                  <tr key={job.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3 font-semibold text-slate-900">{job.title}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/company/${encodeURIComponent(job.companyId)}`)}
                        className="font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        {job.companyName}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                        {job.intakeType}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono-data text-slate-700">{job.compensation}</td>
                    <td className="px-4 py-3 text-slate-600">{job.workMode}</td>
                    <td className="px-5 py-3 text-right">
                      <a
                        href={job.applyUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
                      >
                        Apply
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-6 text-xs text-slate-500">
          <span>© {new Date().getFullYear()} HireRadar — Global Hiring Intelligence Map</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('/privacy')}
              className="hover:text-slate-900 hover:underline cursor-pointer"
            >
              Privacy Policy (DPDP)
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/terms')}
              className="hover:text-slate-900 hover:underline cursor-pointer"
            >
              Terms of Service
            </button>
          </div>
        </footer>
      </main>
    </div>
  );
}
