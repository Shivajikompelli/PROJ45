import { useEffect } from 'react';
import { ArrowLeft, FileText, Radar } from 'lucide-react';

interface LegalPageProps {
  onNavigate: (path: string) => void;
}

export function TermsPage({ onNavigate }: LegalPageProps) {
  useEffect(() => {
    document.title = 'Terms of Service | HireRadar';
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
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
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Map
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10">
        <article className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xs space-y-6">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
              <FileText className="h-3.5 w-3.5" />
              Terms of Service
            </span>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
              Terms of Service
            </h1>
            <p className="mt-1 text-xs text-slate-500">Last updated: December 2026</p>
          </div>

          <section className="space-y-2 text-sm leading-relaxed text-slate-700">
            <h2 className="text-base font-bold text-slate-900">1. Platform Purpose</h2>
            <p>
              HireRadar aggregates public career portals, ATS boards, hackathons, and public news
              signals to help students and professionals discover employers and apply directly on
              official company websites. HireRadar is an informational discovery tool and does not
              guarantee employment or interview outcomes.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-700">
            <h2 className="text-base font-bold text-slate-900">
              2. Third-Party Links, Affiliate Disclosure &amp; Accuracy
            </h2>
            <p>
              Job openings, stipends, deadlines, and layoff signals are refreshed automatically from
              public endpoints and news feeds. Always verify final eligibility, compensation, and
              application deadlines on the employer&apos;s official career portal. Some optional
              upskilling links (such as Coursera course links routed via Cuelinks) are clearly
              labeled <strong>Affiliate</strong> or <strong>Sponsored · Affiliate</strong>; HireRadar
              may earn a commission at no extra cost to you if you sign up through those links.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-700">
            <h2 className="text-base font-bold text-slate-900">3. User Accounts &amp; Acceptable Use</h2>
            <p>
              You agree to provide accurate career profile information if opting into the Recruiter
              Talent Pool and not to abuse, scrape, or submit automated spam against HireRadar APIs
              or sponsored slots.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-700">
            <h2 className="text-base font-bold text-slate-900">4. Privacy &amp; Contact</h2>
            <p>
              Your use of HireRadar is also governed by our{' '}
              <button
                type="button"
                onClick={() => onNavigate('/privacy')}
                className="font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                Privacy Policy
              </button>
              . Questions or takedown requests may be sent to{' '}
              <a
                href="mailto:support@hireradar.site"
                className="font-semibold text-blue-700 hover:underline"
              >
                support@hireradar.site
              </a>
              .
            </p>
          </section>
        </article>
      </main>
    </div>
  );
}
