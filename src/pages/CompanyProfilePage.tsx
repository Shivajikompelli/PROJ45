import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  Building2,
  CheckCircle2,
  ExternalLink,
  Globe,
  GraduationCap,
  MapPin,
  Radar,
} from 'lucide-react';
import { fetchCompanyDetails } from '../lib/radarApi';
import type { CompanyRecord } from '../types/company';

interface CompanyProfilePageProps {
  companySlug: string;
  onNavigate: (path: string) => void;
}

export function CompanyProfilePage({ companySlug, onNavigate }: CompanyProfilePageProps) {
  const [company, setCompany] = useState<CompanyRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    fetchCompanyDetails(decodeURIComponent(companySlug)).then((res) => {
      if (!cancelled) {
        setCompany(res.company);
        setIsLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [companySlug]);

  const allRoles = useMemo(() => {
    if (!company) return [];
    return [
      ...company.fresherRoles.map((r) => ({ ...r, track: 'Fresher' })),
      ...company.internships.map((i) => ({
        id: i.id,
        title: i.title,
        ctcLpa: i.stipendMonthly,
        batch: i.duration,
        mode: 'Hybrid' as const,
        applyUrl: i.applyUrl,
        postedAgo: i.postedAgo,
        track: 'Internship',
      })),
      ...(company.experiencedRoles ?? []).map((r) => ({ ...r, track: 'Experienced' })),
    ];
  }, [company]);

  const jsonLd = useMemo(() => {
    if (!company) return null;
    return {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: company.name,
      url: company.websiteUrl || company.careersUrl,
      description: company.tagline,
      address: {
        '@type': 'PostalAddress',
        streetAddress: company.address,
        addressLocality: company.city,
        addressCountry: company.countryCode || 'IN',
      },
    };
  }, [company]);

  useEffect(() => {
    if (!company) return;
    document.title = `${company.name} Careers, Fresher Jobs & Stability | HireRadar`;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute(
        'content',
        `${company.name} (${company.city}) fresher roles, internships, layoff stability status, official website, and direct career portal apply links.`
      );
    }
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      canonical.setAttribute(
        'href',
        `https://www.hireradar.site/company/${encodeURIComponent(company.id)}`
      );
    }
  }, [company]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}

      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2 cursor-pointer"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Radar className="h-4 w-4" />
            </div>
            <span className="text-sm font-extrabold">HireRadar</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onNavigate(
                company
                  ? `/?company=${encodeURIComponent(company.id)}`
                  : '/'
              )
            }
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-800 cursor-pointer"
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>View on Interactive Map</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 space-y-6">
        <button
          type="button"
          onClick={() => onNavigate('/jobs/hyderabad')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to City Job Directory
        </button>

        {isLoading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading company profile...
          </div>
        ) : !company ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-3">
            <h1 className="text-lg font-extrabold text-slate-900">Company not found</h1>
            <p className="text-xs text-slate-500">
              Search this company live on the interactive global map to pull its verified profile.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              Open Interactive Map
            </button>
          </div>
        ) : (
          <>
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold uppercase text-blue-700">
                      {company.sector}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      {company.tier}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        company.layoffAlerts.length > 0
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {company.layoffAlerts.length > 0 ? (
                        <>
                          <AlertTriangle className="h-3 w-3" />
                          Layoff / Caution Signal
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3 w-3" />
                          Stability: Stable
                        </>
                      )}
                    </span>
                  </div>

                  <h1 className="mt-2.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                    {company.name}
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">{company.tagline}</p>
                  <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <Building2 className="h-3.5 w-3.5 text-slate-400" />
                    {company.address}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {company.websiteUrl && (
                    <a
                      href={company.websiteUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      Website
                    </a>
                  )}
                  <a
                    href={company.careersUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    Official Careers
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                    <Briefcase className="h-3.5 w-3.5 text-emerald-700" />
                    Fresher Roles
                  </div>
                  <div className="mt-1 font-mono-data text-2xl font-extrabold text-slate-900">
                    {company.fresherRoles.length}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                    <GraduationCap className="h-3.5 w-3.5 text-sky-700" />
                    Internships
                  </div>
                  <div className="mt-1 font-mono-data text-2xl font-extrabold text-slate-900">
                    {company.internships.length}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                    <Building2 className="h-3.5 w-3.5 text-blue-700" />
                    Total Live Openings
                  </div>
                  <div className="mt-1 font-mono-data text-2xl font-extrabold text-blue-700">
                    {allRoles.length}
                  </div>
                </div>
              </div>
            </section>

            {/* Open Roles Table */}
            <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="text-base font-extrabold text-slate-900">
                  Open Positions at {company.name} ({allRoles.length})
                </h2>
              </div>
              {allRoles.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No active roles currently cached in the static view. Click{' '}
                  <strong>View on Interactive Map</strong> to run a real-time ATS check or visit the
                  official careers portal above.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Role Title</th>
                        <th className="px-4 py-3">Track</th>
                        <th className="px-4 py-3">Compensation</th>
                        <th className="px-4 py-3">Work Mode</th>
                        <th className="px-5 py-3 text-right">Apply</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {allRoles.map((role) => (
                        <tr key={role.id} className="hover:bg-slate-50/80">
                          <td className="px-5 py-3 font-semibold text-slate-900">{role.title}</td>
                          <td className="px-4 py-3">
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                              {role.track}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono-data text-slate-700">{role.ctcLpa}</td>
                          <td className="px-4 py-3 text-slate-600">{role.mode}</td>
                          <td className="px-5 py-3 text-right">
                            <a
                              href={role.applyUrl}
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
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
