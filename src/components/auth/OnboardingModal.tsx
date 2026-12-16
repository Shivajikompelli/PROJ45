import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, Sparkles, X } from 'lucide-react';
import { upsertUserProfile, type CareerStatus, type UserProfile } from '../../lib/authService';

interface OnboardingModalProps {
  isOpen: boolean;
  initialProfile: UserProfile;
  onSaved: (profile: UserProfile) => void;
  onClose: () => void;
}

const CAREER_STATUS_OPTIONS: Array<{ value: CareerStatus; label: string; hint: string }> = [
  { value: 'student', label: 'Student', hint: 'Currently pursuing degree' },
  { value: 'fresher', label: 'Fresher', hint: '0–1 yr experience / grad' },
  { value: 'experienced', label: 'Experienced', hint: '1+ yrs working professional' },
];

const GRAD_YEARS = [2025, 2026, 2027, 2028];

const CITY_CHOICES = [
  'Hyderabad',
  'Bengaluru',
  'Pune',
  'Chennai',
  'NCR',
  'Mumbai',
  'Remote / Global',
];

const TARGET_ROLE_CHOICES = [
  'Full Stack',
  'AI/ML',
  'Java Backend',
  'Cloud / DevOps',
  'Data Analytics',
  'Frontend / React',
  'Cybersecurity',
  'Core Engineering',
];

const SKILL_CHOICES = [
  'Python',
  'Java',
  'TypeScript / React',
  'Node.js',
  'SQL',
  'AWS / GCP',
  'C++ / DSA',
  'PyTorch / GenAI',
  'Docker / K8s',
  'VLSI / Core',
];

export function OnboardingModal({
  isOpen,
  initialProfile,
  onSaved,
  onClose,
}: OnboardingModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [form, setForm] = useState<UserProfile>({
    ...initialProfile,
    careerStatus: initialProfile.careerStatus ?? 'student',
    graduationYear: initialProfile.graduationYear ?? 2026,
  });
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setErrorMsg(null);
      setForm({
        ...initialProfile,
        careerStatus: initialProfile.careerStatus ?? 'student',
        graduationYear: initialProfile.graduationYear ?? 2026,
      });
    }
  }, [isOpen, initialProfile]);

  if (!isOpen) return null;

  const toggleItem = (field: 'preferredCities' | 'skills' | 'targetRoles', val: string) => {
    setForm((prev) => {
      const exists = prev[field].includes(val);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((x) => x !== val) : [...prev[field], val],
      };
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      setStep(2);
      return;
    }
    setErrorMsg(null);
    setIsSaving(true);
    const updated: UserProfile = {
      ...form,
      careerStatus: form.careerStatus ?? 'student',
      consentUpdatedAt: new Date().toISOString(),
    };
    const res = await upsertUserProfile(updated);
    setIsSaving(false);
    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    onSaved(updated);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="bento-surface flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Step Indicator */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-700 text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-extrabold text-slate-900">
                  Personalize Your Career Profile
                </h2>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono-data text-[10px] font-bold text-slate-600">
                  Step {step} / 2
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                {step === 1
                  ? 'Career stage, graduation batch & target hiring cities'
                  : 'Target roles, top skills & privacy preferences'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile setup"
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Step Progress Bar */}
        <div className="h-1 w-full bg-slate-100">
          <div
            className="h-full bg-blue-700 transition-all duration-300"
            style={{ width: step === 1 ? '50%' : '100%' }}
          />
        </div>

        <form onSubmit={handleSubmit} className="drawer-scroll flex-1 overflow-y-auto p-5 space-y-4">
          {step === 1 ? (
            <>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Career Status
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {CAREER_STATUS_OPTIONS.map((opt) => {
                    const active = form.careerStatus === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, careerStatus: opt.value }))}
                        className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                          active
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-xs font-bold">{opt.label}</div>
                        <div
                          className={`mt-0.5 text-[10px] ${
                            active ? 'text-slate-300' : 'text-slate-400'
                          }`}
                        >
                          {opt.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Graduation Year
                  </label>
                  <div className="flex gap-1.5">
                    {GRAD_YEARS.map((yr) => (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, graduationYear: yr }))}
                        className={`flex-1 rounded-xl border py-2 font-mono-data text-xs font-bold transition-all cursor-pointer ${
                          form.graduationYear === yr
                            ? 'border-blue-700 bg-blue-700 text-white'
                            : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {yr}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Degree
                  </label>
                  <input
                    type="text"
                    value={form.degree}
                    onChange={(e) => setForm((p) => ({ ...p, degree: e.target.value }))}
                    placeholder="e.g. B.Tech CSE / MCA / MBA"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    College or Current Company
                  </label>
                  <input
                    type="text"
                    value={form.collegeOrCompany}
                    onChange={(e) => setForm((p) => ({ ...p, collegeOrCompany: e.target.value }))}
                    placeholder="e.g. JNTU Hyderabad / TCS"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Preferred Work Mode
                  </label>
                  <select
                    value={form.workMode}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        workMode: e.target.value as UserProfile['workMode'],
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
                  >
                    <option value="Any">Any (Remote / Hybrid / Onsite)</option>
                    <option value="Remote">Remote</option>
                    <option value="Hybrid">Hybrid</option>
                    <option value="Onsite">Onsite</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Preferred Hiring Cities
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {CITY_CHOICES.map((city) => {
                    const active = form.preferredCities.includes(city);
                    return (
                      <button
                        key={city}
                        type="button"
                        onClick={() => toggleItem('preferredCities', city)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                          active
                            ? 'bg-blue-700 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {city}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Target Roles
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {TARGET_ROLE_CHOICES.map((role) => {
                    const active = form.targetRoles.includes(role);
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => toggleItem('targetRoles', role)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {role}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Top Skills
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {SKILL_CHOICES.map((skill) => {
                    const active = form.skills.includes(skill);
                    return (
                      <button
                        key={skill}
                        type="button"
                        onClick={() => toggleItem('skills', skill)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                          active
                            ? 'bg-emerald-700 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {skill}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    GitHub URL <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <input
                    type="url"
                    value={form.githubUrl}
                    onChange={(e) => setForm((p) => ({ ...p, githubUrl: e.target.value }))}
                    placeholder="https://github.com/username"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    LinkedIn URL <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <input
                    type="url"
                    value={form.linkedinUrl}
                    onChange={(e) => setForm((p) => ({ ...p, linkedinUrl: e.target.value }))}
                    placeholder="https://linkedin.com/in/username"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Unbundled DPDP Act 2023 Opt-In Consents (all default FALSE) */}
              <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 p-3 space-y-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Optional Privacy &amp; Discovery Consents (DPDP Compliant)
                </p>
                <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.consentRecruiterPool}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, consentRecruiterPool: e.target.checked }))
                    }
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <span>
                    <strong className="font-semibold text-slate-900">Recruiter Talent Pool</strong>{' '}
                    — Allow verified hiring teams to discover my skills &amp; batch for interview
                    shortlists.
                  </span>
                </label>
                <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.consentJobAlerts}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, consentJobAlerts: e.target.checked }))
                    }
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <span>
                    <strong className="font-semibold text-slate-900">Job &amp; Hackathon Alerts</strong>{' '}
                    — Notify me when saved companies publish Fresher/Intern roles or hackathons.
                  </span>
                </label>
                <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.consentPartnerOffers}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, consentPartnerOffers: e.target.checked }))
                    }
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <span>
                    <strong className="font-semibold text-slate-900">Partner Offers</strong> — Show
                    relevant interview prep, cloud certification &amp; EdTech partner discounts.
                  </span>
                </label>
                <p className="pt-1 text-[10px] text-slate-500">
                  Manage consents or request export/deletion anytime. Read our{' '}
                  <a href="/privacy" target="_blank" rel="noreferrer" className="font-semibold text-blue-700 hover:underline">
                    Privacy Policy
                  </a>{' '}
                  &amp;{' '}
                  <a href="/terms" target="_blank" rel="noreferrer" className="font-semibold text-blue-700 hover:underline">
                    Terms
                  </a>
                  .
                </p>
              </div>
            </>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <div>
              {step === 2 ? (
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  Skip for now
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {step === 2 && (
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  Skip for now
                </button>
              )}
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-800 cursor-pointer disabled:opacity-60"
              >
                {step === 1 ? (
                  <>
                    <span>Next</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    {isSaving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    <span>Save Profile</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
