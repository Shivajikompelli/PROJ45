import { useEffect } from 'react';
import { ArrowLeft, Radar, ShieldCheck } from 'lucide-react';

interface LegalPageProps {
  onNavigate: (path: string) => void;
}

export function PrivacyPage({ onNavigate }: LegalPageProps) {
  useEffect(() => {
    document.title = 'Privacy Policy & DPDP Compliance | HireRadar';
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
            <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              India DPDP Act 2023 &amp; GDPR Aligned
            </span>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
              Privacy Policy
            </h1>
            <p className="mt-1 text-xs text-slate-500">Last updated: December 2026</p>
          </div>

          <section className="space-y-2 text-sm leading-relaxed text-slate-700">
            <h2 className="text-base font-bold text-slate-900">1. What Information We Collect</h2>
            <p>
              You can browse the HireRadar map, company directory, and job listings without creating
              an account. If you choose to sign in (via Google OAuth or Email/Password) to sync your
              Watchlist or track job applications, we store only the career profile fields you
              explicitly provide:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm">
              <li>Account identity: full name, email address, and profile avatar.</li>
              <li>
                Career details: career status (Student / Fresher / Experienced), graduation batch,
                college or current company, degree, preferred cities, work mode, target roles, and
                skills.
              </li>
              <li>Optional links: GitHub, LinkedIn, or public resume URL.</li>
              <li>
                Cloud Watchlist &amp; Application Tracker: saved companies and job application
                statuses protected by Supabase Row Level Security (only accessible by your account).
              </li>
            </ul>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-700">
            <h2 className="text-base font-bold text-slate-900">
              2. Unbundled Opt-In Consents (DPDP Act)
            </h2>
            <p>
              All promotional and discovery consents are <strong>off by default</strong> and
              individually controllable from your Profile settings at any time:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm">
              <li>
                <strong>Recruiter Talent Pool:</strong> Only if you explicitly opt in may verified
                hiring teams discover your skills and graduation batch for interview shortlists.
              </li>
              <li>
                <strong>Job &amp; Hackathon Alerts:</strong> Sends notifications when your saved
                companies publish fresher/intern roles or hackathons.
              </li>
              <li>
                <strong>Partner Offers:</strong> Displays relevant interview prep, cloud
                certification, and career partner offers.
              </li>
            </ul>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-700">
            <h2 className="text-base font-bold text-slate-900">
              3. Sponsored Content, Affiliate Links &amp; Aggregated Analytics
            </h2>
            <p>
              HireRadar displays clearly labeled <strong>Sponsored</strong> partner cards and{' '}
              <strong>Affiliate</strong> upskilling links (including Coursera course links routed
              through Cuelinks) to keep the platform free. If you enroll or purchase through an
              affiliate link, HireRadar may earn a referral commission at no additional cost to you.
              Affiliate partnerships never influence job rankings, match scores, or direct employer
              application links. We never sell your raw email address or private contact details to
              third-party data brokers.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-700">
            <h2 className="text-base font-bold text-slate-900">
              4. Data Export, Consent Withdrawal &amp; Account Deletion
            </h2>
            <p>
              Under the Digital Personal Data Protection (DPDP) Act and GDPR, you have the right to
              withdraw any consent toggle, export a copy of your profile &amp; saved watchlist, or
              permanently delete your account and all associated rows at any time. Update your
              consents directly in the Profile modal, or email{' '}
              <a
                href="mailto:privacy@hireradar.site"
                className="font-semibold text-blue-700 hover:underline"
              >
                privacy@hireradar.site
              </a>{' '}
              with your registered email for a full export or deletion within 48 hours.
            </p>
          </section>
        </article>
      </main>
    </div>
  );
}
