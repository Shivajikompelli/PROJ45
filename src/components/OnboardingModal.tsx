import { useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, Sparkles, X } from 'lucide-react';
import { upsertUserProfile, type CareerStage, type UserProfile } from '../lib/authService';

interface OnboardingModalProps {
  isOpen: boolean;
  initialProfile: UserProfile;
  onSaved: (profile: UserProfile) => void;
  onClose: () => void;
}

const STAGES: CareerStage[] = [
  'Student',
  'Fresher',
  'Working (1-3 yrs)',
  'Experienced (3+ yrs)',
];

const CITY_CHOICES = [
  'Hyderabad',
  'Bengaluru',
  'Pune',
  'Chennai',
  'NCR',
  'Mumbai',
  'Remote / Global',
];

const SKILL_CHOICES = [
  'Python',
  'Java',
  'JavaScript / React',
  'Node.js',
  'SQL / Data',
  'AWS / Cloud',
  'AI / ML',
  'C++ / DSA',
  'Cybersecurity',
  'Core Eng / Non-IT',
];

export function OnboardingModal({
  isOpen,
  initialProfile,
  onSaved,
  onClose,
}: OnboardingModalProps) {
  const [form, setForm] = useState<UserProfile>(initialProfile);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const toggleItem = (field: 'preferredCities' | 'primarySkills', val: string) => {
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
    setErrorMsg(null);
    setIsSaving(true);
    const updated: UserProfile = { ...form, onboardingCompleted: true };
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
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-700 text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                Personalize Your Career Profile
              </h2>
              <p className="text-[11px] text-slate-500">
                15-second setup for matched fresher/intern roles &amp; recruiter invites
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

        <form onSubmit={handleSubmit} className="drawer-scroll flex-1 overflow-y-auto p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                placeholder="Your full name"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Graduation Year / Batch
              </label>
              <select
                value={form.graduationYear}
                onChange={(e) => setForm((p) => ({ ...p, graduationYear: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
              >
                <option value="2028">2028 Batch</option>
                <option value="2027">2027 Batch</option>
                <option value="2026">2026 Batch</option>
                <option value="2025">2025 Batch</option>
                <option value="2024 or earlier">2024 or earlier</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
              Current Career Stage
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {STAGES.map((stage) => (
                <button
                  key={stage}
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, careerStage: stage }))}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                    form.careerStage === stage
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {stage}
                </button>
              ))}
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
                LinkedIn / GitHub / Resume URL
              </label>
              <input
                type="url"
                value={form.resumeOrLinkedinUrl}
                onChange={(e) => setForm((p) => ({ ...p, resumeOrLinkedinUrl: e.target.value }))}
                placeholder="https://linkedin.com/in/..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
              Preferred Cities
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

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
              Primary Skills
            </label>
            <div className="flex flex-wrap gap-1.5">
              {SKILL_CHOICES.map((skill) => {
                const active = form.primarySkills.includes(skill);
                return (
                  <button
                    key={skill}
                    type="button"
                    onClick={() => toggleItem('primarySkills', skill)}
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

          {/* Explicit DPDP / GDPR Consent Controls */}
          <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 p-3 space-y-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Recruiter &amp; Privacy Preferences
            </p>
            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.openToRecruiters}
                onChange={(e) => setForm((p) => ({ ...p, openToRecruiters: e.target.checked }))}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                <strong className="font-semibold text-slate-900">Open to Recruiter Invites</strong>{' '}
                — Let verified hiring teams discover my skills &amp; batch for interview shortlists.
              </span>
            </label>
            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.consentJobAlerts}
                onChange={(e) => setForm((p) => ({ ...p, consentJobAlerts: e.target.checked }))}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>Send me alerts when my saved companies post Fresher/Intern roles or hackathons.</span>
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
              <span>Show relevant interview prep, certification &amp; partner career offers.</span>
            </label>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Skip for now
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-800 cursor-pointer disabled:opacity-60"
            >
              {isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              <span>Save Profile</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
