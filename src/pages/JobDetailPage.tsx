import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  Building2,
  ExternalLink,
  Flag,
  MapPin,
  Radar,
  ShieldCheck,
} from 'lucide-react';
import { SEED_COMPANIES } from '../data/companies';
import {
  isRecentlyVerified,
  reportBrokenLink,
  sanitizeDisplaySkills,
} from '../lib/radarApi';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface JobDetailRecord {
  id: string;
  companyId: string;
  companyName: string;
  companyCity: string;
  companyHub: string;
  companyIndustry: string;
  companySector: string;
  careersUrl: string;
  title: string;
  intakeType: string;
  compensation: string;
  batchOrDuration: string;
  workMode: string;
  skills: string[];
  postedAgo: string;
  postedAt?: string;
  lastCheckedAt?: string;
  checkStatus?: string;
  applyUrl: string;
  sourceTier?: string;
  isActive: boolean;
}

interface JobDetailPageProps {
  jobId: string;
  onNavigate: (path: string) => void;
}

function cityToSlug(city: string): string {
  const low = (city || '').toLowerCase();
  if (low.includes('bengaluru') || low.includes('bangalore')) return 'bengaluru';
  if (low.includes('pune')) return 'pune';
  if (low.includes('chennai')) return 'chennai';
  if (low.includes('mumbai')) return 'mumbai';
  if (low.includes('ncr') || low.includes('delhi') || low.includes('gurgaon') || low.includes('noida')) {
    return 'delhi-ncr';
  }
  return 'hyderabad';
}

export function JobDetailPage({ jobId, onNavigate }: JobDetailPageProps) {
  const [job, setJob] = useState<JobDetailRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [reported, setReported] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadJob() {
      setIsLoading(true);
      const decodedId = decodeURIComponent(jobId);

      if (isSupabaseConfigured && supabase) {
        try {
          const { data } = await supabase
            .from('job_intakes')
            .select(
              'id, company_id, intake_type, title, compensation, batch_or_duration, work_mode, skills, posted_ago, posted_at, last_checked_at, check_status, apply_url, source_tier, is_active, created_at, companies!inner(id, name, city, hub, industry, sector, careers_url)'
            )
            .eq('id', decodedId)
            .maybeSingle();

          if (!cancelled && data) {
            const row = data as Record<string, unknown>;
            const compRaw = row.companies;
            const comp = (Array.isArray(compRaw) ? compRaw[0] : compRaw) as
              | Record<string, unknown>
              | undefined;
            setJob({
              id: String(row.id),
              companyId: String(comp?.id ?? row.company_id ?? ''),
              companyName: String(comp?.name ?? 'Employer'),
              companyCity: String(comp?.city ?? 'India'),
              companyHub: String(comp?.hub ?? ''),
              companyIndustry: String(comp?.industry ?? 'Technology'),
              companySector: String(comp?.sector ?? 'IT'),
              careersUrl: String(comp?.careers_url ?? ''),
              title: String(row.title ?? ''),
              intakeType: String(row.intake_type ?? 'fresher'),
              compensation: String(row.compensation ?? 'Competitive'),
              batchOrDuration: String(row.batch_or_duration ?? '2025 / 2026'),
              workMode: String(row.work_mode ?? 'Hybrid'),
              skills: sanitizeDisplaySkills(row.skills as string[] | null),
              postedAgo: String(row.posted_ago ?? 'Recently listed'),
              postedAt: row.posted_at
                ? String(row.posted_at)
                : row.created_at
                  ? String(row.created_at)
                  : undefined,
              lastCheckedAt: row.last_checked_at ? String(row.last_checked_at) : undefined,
              checkStatus: row.check_status ? String(row.check_status) : undefined,
              applyUrl: String(row.apply_url ?? ''),
              sourceTier: row.source_tier ? String(row.source_tier) : undefined,
              isActive: Boolean(row.is_active),
            });
            setIsLoading(false);
            return;
          }
        } catch {
          // fallback below
        }
      }

      // Fallback search in seed data
      for (const c of SEED_COMPANIES) {
        const allRoles = [
          ...c.fresherRoles.map((r) => ({ ...r, intakeType: 'fresher', comp: r.ctcLpa, batch: r.batch })),
          ...(c.experiencedRoles ?? []).map((r) => ({ ...r, intakeType: 'experienced', comp: r.ctcLpa, batch: r.batch })),
          ...c.internships.map((i) => ({
            ...i,
            intakeType: 'internship',
            comp: i.stipendMonthly,
            batch: i.duration,
            mode: 'Hybrid' as const,
          })),
        ];
        const found = allRoles.find((r) => r.id === decodedId);
        if (found && !cancelled) {
          setJob({
            id: found.id,
            companyId: c.id,
            companyName: c.name,
            companyCity: c.city,
            companyHub: c.hub,
            companyIndustry: c.industry,
            companySector: c.sector,
            careersUrl: c.careersUrl,
            title: found.title,
            intakeType: found.intakeType,
            compensation: found.comp,
            batchOrDuration: found.batch,
            workMode: found.mode,
            skills: sanitizeDisplaySkills(found.skills),
            postedAgo: found.postedAgo,
            applyUrl: found.applyUrl,
            sourceTier: found.sourceTier,
            isActive: true,
          });
          setIsLoading(false);
          return;
        }
      }

      if (!cancelled) {
        setJob(null);
        setIsLoading(false);
      }
    }

    void loadJob();
    return () => {
      cancelled = true;
    };
  }, [jobId]);

  useEffect(() => {
    const canonicalUrl = `https://www.hireradar.site/job/${encodeURIComponent(jobId)}`;
    const link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (link) link.href = canonicalUrl;

    if (job && job.isActive) {
      document.title = `${job.title} at ${job.companyName} (${job.companyCity}) — HireRadar`;
      const metaDesc = document.querySelector<HTMLMetaElement>('meta[name="description"]');
      if (metaDesc) {
        metaDesc.content = `${job.companyName} is hiring for ${job.title} in ${job.companyHub || job.companyCity} (${job.workMode}). View skills, verification status, and apply directly on HireRadar.`;
      }
    } else if (!isLoading) {
      document.title = 'Job Listing Closed or Not Found — HireRadar';
    }
  }, [job, jobId, isLoading]);

  const liveVerified = job ? isRecentlyVerified(job.checkStatus, job.lastCheckedAt) : false;
  const isUncheckable = job?.checkStatus === 'uncheckable';

  // Emit JobPosting JSON-LD ONLY for accurate, open listings
  const jobPostingJsonLd =
    job && job.isActive
      ? {
          '@context': 'https://schema.org',
          '@type': 'JobPosting',
          title: job.title,
          description: `<p>${job.companyName} is hiring for <strong>${job.title}</strong> (${job.workMode}) in ${job.companyHub ? `${job.companyHub}, ` : ''}${job.companyCity}. Compensation: ${job.compensation}.${job.skills.length > 0 ? ` Key skills: ${job.skills.join(', ')}.` : ''}</p>`,
          identifier: {
            '@type': 'PropertyValue',
            name: job.companyName,
            value: job.id,
          },
          datePosted: (job.postedAt || new Date().toISOString()).slice(0, 10),
          employmentType: job.intakeType === 'internship' ? 'INTERN' : 'FULL_TIME',
          hiringOrganization: {
            '@type': 'Organization',
            name: job.companyName,
            sameAs: `https://www.hireradar.site/company/${encodeURIComponent(job.companyId)}`,
          },
          jobLocation: {
            '@type': 'Place',
            address: {
              '@type': 'PostalAddress',
              streetAddress: job.companyHub || job.companyCity,
              addressLocality: job.companyCity,
              addressCountry: 'IN',
            },
          },
          directApply: job.sourceTier === 'ATS_DIRECT' || job.sourceTier === 'WORKDAY_PORTAL',
          url: `https://www.hireradar.site/job/${encodeURIComponent(job.id)}`,
        }
      : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {jobPostingJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jobPostingJsonLd) }}
        />
      )}

      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => onNavigate(job ? `/jobs/${cityToSlug(job.companyCity)}` : '/jobs/hyderabad')}
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{job ? `${job.companyCity} Jobs` : 'Browse Jobs'}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate(job ? `/map?company=${encodeURIComponent(job.companyId)}` : '/map')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Radar className="h-3.5 w-3.5" />
            <span>Open on Map</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        {isLoading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading job details...
          </div>
        ) : !job || !job.isActive ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-3">
            <h1 className="text-xl font-extrabold text-slate-900">
              {job ? `${job.title} — Closed` : 'Job Listing Not Found'}
            </h1>
            <p className="text-sm text-slate-600">
              This opening is no longer accepting applications or has been archived by HireRadar.
            </p>
            <div className="pt-2 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/jobs/hyderabad')}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
              >
                Browse Open Jobs
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/map')}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Explore Map
              </button>
            </div>
          </div>
        ) : (
          <article className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className="rounded-md bg-blue-50 px-2 py-0.5 text-blue-700">
                    {job.companySector}
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">
                    {job.workMode}
                  </span>
                  {liveVerified && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-700 border border-emerald-200/70">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Live Verified
                    </span>
                  )}
                  {isUncheckable && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-slate-500">
                      <AlertCircle className="h-3.5 w-3.5" />
                      Check unavailable
                    </span>
                  )}
                </div>
                <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900">
                  {job.title}
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/company/${encodeURIComponent(job.companyId)}`)}
                    className="inline-flex items-center gap-1.5 font-bold text-slate-900 hover:text-blue-700 cursor-pointer"
                  >
                    <Building2 className="h-4 w-4 text-slate-400" />
                    {job.companyName}
                  </button>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-4 w-4 text-slate-400" />
                    {job.companyHub ? `${job.companyHub}, ` : ''}
                    {job.companyCity}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-data font-semibold text-emerald-700">
                    <Briefcase className="h-4 w-4" />
                    {job.compensation}
                  </span>
                </div>
              </div>

              {job.applyUrl && (
                <a
                  href={job.applyUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-blue-800"
                >
                  <span>Apply Now</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            {job.skills.length > 0 && (
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Skills
                </h2>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {job.skills.map((s) => (
                    <span
                      key={s}
                      className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-500">
              <div className="flex flex-wrap items-center gap-3">
                <span>Posted: {job.postedAt ? job.postedAt.slice(0, 10) : job.postedAgo}</span>
                {job.lastCheckedAt && (
                  <span>· Last checked: {job.lastCheckedAt.slice(0, 10)}</span>
                )}
              </div>
              <button
                type="button"
                disabled={reported}
                onClick={async () => {
                  await reportBrokenLink({
                    jobId: job.id,
                    companyId: job.companyId,
                    jobTitle: job.title,
                    applyUrl: job.applyUrl,
                  });
                  setReported(true);
                }}
                className={`inline-flex items-center gap-1 font-semibold cursor-pointer ${
                  reported ? 'text-amber-700' : 'text-slate-500 hover:text-rose-600'
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                <span>{reported ? 'Reported broken link' : 'Report broken link'}</span>
              </button>
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
