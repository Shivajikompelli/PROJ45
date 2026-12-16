import { useState } from 'react';
import {
  Bookmark,
  Briefcase,
  Building2,
  CheckCircle2,
  Code2,
  Download,
  Edit3,
  ExternalLink,
  Globe,
  LogOut,
  MapPin,
  ShieldCheck,
  UserCircle2,
  X,
} from 'lucide-react';
import {
  upsertUserProfile,
  type AppliedJobRecord,
  type AppliedJobStatus,
  type UserProfile,
} from '../../lib/authService';
import type { SavedCompanyEntry } from '../../lib/savedCompanies';

type DashboardTab = 'overview' | 'watchlist' | 'applications' | 'privacy';

interface ProfileDashboardModalProps {
  isOpen: boolean;
  profile: UserProfile;
  savedCompanies: Record<string, SavedCompanyEntry>;
  appliedJobs: Record<string, AppliedJobRecord>;
  onClose: () => void;
  onEditProfile: () => void;
  onProfileUpdated: (updated: UserProfile) => void;
  onJumpToCompany: (companyId: string, coords: [number, number]) => void;
  onUpdateJobStatus: (job: AppliedJobRecord) => void;
  onSignOut: () => void;
}

const JOB_STATUSES: AppliedJobStatus[] = ['saved', 'applied', 'interviewing', 'rejected'];

export function ProfileDashboardModal({
  isOpen,
  profile,
  savedCompanies,
  appliedJobs,
  onClose,
  onEditProfile,
  onProfileUpdated,
  onJumpToCompany,
  onUpdateJobStatus,
  onSignOut,
}: ProfileDashboardModalProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [savingConsent, setSavingConsent] = useState(false);
  const [consentSavedToast, setConsentSavedToast] = useState(false);

  if (!isOpen) return null;

  const savedList = Object.values(savedCompanies);
  const appliedList = Object.values(appliedJobs);

  const initials = (profile.fullName || profile.email || 'U')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleToggleConsent = async (
    key: 'consentRecruiterPool' | 'consentJobAlerts' | 'consentPartnerOffers'
  ) => {
    setSavingConsent(true);
    setConsentSavedToast(false);
    const updated: UserProfile = {
      ...profile,
      [key]: !profile[key],
      consentUpdatedAt: new Date().toISOString(),
    };
    const res = await upsertUserProfile(updated);
    setSavingConsent(false);
    if (!res.error) {
      onProfileUpdated(updated);
      setConsentSavedToast(true);
      window.setTimeout(() => setConsentSavedToast(false), 2500);
    }
  };

  const handleExportMyData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      profile,
      savedCompanies: savedList,
      appliedJobs: appliedList,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hireradar-my-data-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="bento-surface flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top User Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 bg-slate-50/70 px-6 py-5">
          <div className="flex items-center gap-3.5 min-w-0">
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.fullName}
                className="h-12 w-12 rounded-2xl object-cover ring-2 ring-white shadow-xs shrink-0"
              />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-sm font-extrabold text-white shadow-xs">
                {initials}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-extrabold text-slate-900">
                  {profile.fullName || 'HireRadar Member'}
                </h2>
                {profile.careerStatus && (
                  <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-blue-700">
                    {profile.careerStatus}
                  </span>
                )}
                {profile.graduationYear && (
                  <span className="rounded-md bg-slate-200/70 px-2 py-0.5 font-mono-data text-[10px] font-bold text-slate-700">
                    {profile.graduationYear} Batch
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-slate-500 mt-0.5">{profile.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onEditProfile}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700 transition-colors cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>Edit Profile</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dashboard"
              className="rounded-xl p-2 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 border-b border-slate-100 px-6 py-2.5 bg-white">
          {(
            [
              { key: 'overview', label: 'Overview', icon: UserCircle2 },
              { key: 'watchlist', label: `Watchlist (${savedList.length})`, icon: Bookmark },
              { key: 'applications', label: `Applications (${appliedList.length})`, icon: Briefcase },
              { key: 'privacy', label: 'Privacy & Data', icon: ShieldCheck },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="drawer-scroll flex-1 overflow-y-auto p-6 space-y-5">
          {activeTab === 'overview' && (
            <>
              {/* KPI Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                  <div className="text-[11px] font-semibold text-slate-500">Saved Companies</div>
                  <div className="mt-1 font-mono-data text-xl font-extrabold text-slate-900">
                    {savedList.length}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                  <div className="text-[11px] font-semibold text-slate-500">Tracked Jobs</div>
                  <div className="mt-1 font-mono-data text-xl font-extrabold text-blue-700">
                    {appliedList.length}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                  <div className="text-[11px] font-semibold text-slate-500">Recruiter Pool</div>
                  <div
                    className={`mt-1 text-sm font-extrabold ${
                      profile.consentRecruiterPool ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    {profile.consentRecruiterPool ? 'Opted In' : 'Off'}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                  <div className="text-[11px] font-semibold text-slate-500">Job Alerts</div>
                  <div
                    className={`mt-1 text-sm font-extrabold ${
                      profile.consentJobAlerts ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    {profile.consentJobAlerts ? 'Enabled' : 'Off'}
                  </div>
                </div>
              </div>

              {/* Career Details Card */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[11px] font-semibold text-slate-400">
                      College / Company
                    </span>
                    <p className="mt-0.5 font-semibold text-slate-900">
                      {profile.collegeOrCompany || 'Not added yet'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] font-semibold text-slate-400">
                      Degree &amp; Work Mode
                    </span>
                    <p className="mt-0.5 font-semibold text-slate-900">
                      {profile.degree || 'Degree not set'} · {profile.workMode}
                    </p>
                  </div>
                </div>

                <div>
                  <span className="text-[11px] font-semibold text-slate-400">Preferred Cities</span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {profile.preferredCities.length > 0 ? (
                      profile.preferredCities.map((c) => (
                        <span
                          key={c}
                          className="rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700"
                        >
                          {c}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-400">None selected</span>
                    )}
                  </div>
                </div>

                <div>
                  <span className="text-[11px] font-semibold text-slate-400">Target Roles</span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {profile.targetRoles.length > 0 ? (
                      profile.targetRoles.map((r) => (
                        <span
                          key={r}
                          className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                        >
                          {r}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-400">Click Edit Profile to add roles</span>
                    )}
                  </div>
                </div>

                <div>
                  <span className="text-[11px] font-semibold text-slate-400">Top Skills</span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {profile.skills.length > 0 ? (
                      profile.skills.map((s) => (
                        <span
                          key={s}
                          className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700"
                        >
                          {s}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-400">Click Edit Profile to add skills</span>
                    )}
                  </div>
                </div>

                {(profile.githubUrl || profile.linkedinUrl) && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                    {profile.githubUrl && (
                      <a
                        href={profile.githubUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Code2 className="h-3.5 w-3.5" />
                        GitHub
                        <ExternalLink className="h-3 w-3 text-slate-400" />
                      </a>
                    )}
                    {profile.linkedinUrl && (
                      <a
                        href={profile.linkedinUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                      >
                        <Globe className="h-3.5 w-3.5" />
                        LinkedIn
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'watchlist' && (
            <div className="space-y-2.5">
              {savedList.length === 0 ? (
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-8 text-center">
                  <Bookmark className="mx-auto h-6 w-6 text-slate-300" />
                  <p className="mt-2 text-xs font-semibold text-slate-700">
                    No saved companies yet
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Click the bookmark icon on any company pin to build your cloud-synced watchlist.
                  </p>
                </div>
              ) : (
                savedList.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-xs font-bold text-white">
                        {item.shortCode}
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-xs font-bold text-slate-900">{item.name}</h3>
                        <p className="truncate text-[11px] text-slate-500">
                          {item.city} · {item.industry}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onJumpToCompany(item.id, item.coordinates);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                      >
                        <MapPin className="h-3 w-3" />
                        Map
                      </button>
                      {item.careersUrl && (
                        <a
                          href={item.careersUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
                        >
                          Careers
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'applications' && (
            <div className="space-y-2.5">
              {appliedList.length === 0 ? (
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-8 text-center">
                  <Briefcase className="mx-auto h-6 w-6 text-slate-300" />
                  <p className="mt-2 text-xs font-semibold text-slate-700">
                    No tracked applications yet
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Click <strong>Track</strong> on any role inside a company drawer to log your
                    applications here.
                  </p>
                </div>
              ) : (
                appliedList.map((job) => (
                  <div
                    key={job.jobId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5"
                  >
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold text-slate-900">{job.jobTitle}</h3>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                        <Building2 className="h-3 w-3 text-slate-400" />
                        {job.companyId}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={job.status}
                        onChange={(e) =>
                          onUpdateJobStatus({
                            ...job,
                            status: e.target.value as AppliedJobStatus,
                          })
                        }
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 focus:border-slate-900 focus:outline-none"
                      >
                        {JOB_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st.charAt(0).toUpperCase() + st.slice(1)}
                          </option>
                        ))}
                      </select>
                      {job.applyUrl && (
                        <a
                          href={job.applyUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800"
                        >
                          Open
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'privacy' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">
                    Unbundled DPDP Consent Controls
                  </span>
                  {consentSavedToast && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Saved
                    </span>
                  )}
                </div>

                {(
                  [
                    {
                      key: 'consentRecruiterPool',
                      title: 'Recruiter Talent Pool',
                      desc: 'Allow verified hiring teams to discover your skills & batch for interview shortlists.',
                    },
                    {
                      key: 'consentJobAlerts',
                      title: 'Job & Hackathon Alerts',
                      desc: 'Receive alerts when saved companies publish fresher/intern openings.',
                    },
                    {
                      key: 'consentPartnerOffers',
                      title: 'Partner Career Offers',
                      desc: 'Show relevant interview prep, cloud certification & EdTech partner offers.',
                    },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-3 cursor-pointer"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900">{item.title}</div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{item.desc}</p>
                    </div>
                    <input
                      type="checkbox"
                      disabled={savingConsent}
                      checked={profile[item.key]}
                      onChange={() => void handleToggleConsent(item.key)}
                      className="mt-1 h-4 w-4 rounded border-slate-300"
                    />
                  </label>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4">
                <div>
                  <h3 className="text-xs font-bold text-slate-900">Export Your Personal Data</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Download a JSON copy of your profile, saved watchlist, and tracked applications.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportMyData}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export JSON
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-6 py-3.5">
          <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
            <a href="/privacy" target="_blank" rel="noreferrer" className="hover:text-slate-900">
              Privacy Policy
            </a>
            <span>·</span>
            <a href="/terms" target="_blank" rel="noreferrer" className="hover:text-slate-900">
              Terms
            </a>
          </div>
          <button
            type="button"
            onClick={() => {
              onSignOut();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
