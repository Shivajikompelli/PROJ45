import type { User } from '@supabase/supabase-js';
import type { CompanyRecord } from '../types/company';
import type { SavedCompanyEntry } from './savedCompanies';
import { isSupabaseConfigured, supabase } from './supabase';

export type CareerStatus = 'student' | 'fresher' | 'experienced';
export type AppliedJobStatus = 'saved' | 'applied' | 'interviewing' | 'rejected';

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string;
  careerStatus: CareerStatus | null;
  graduationYear: number | null;
  collegeOrCompany: string;
  degree: string;
  preferredCities: string[];
  workMode: 'Onsite' | 'Hybrid' | 'Remote' | 'Any';
  skills: string[];
  targetRoles: string[];
  githubUrl: string;
  linkedinUrl: string;
  resumeUrl: string;
  // Unbundled DPDP Act 2023 / GDPR opt-in consents (default FALSE)
  consentRecruiterPool: boolean;
  consentJobAlerts: boolean;
  consentPartnerOffers: boolean;
  consentUpdatedAt: string | null;
}

export interface AppliedJobRecord {
  jobId: string;
  companyId: string;
  jobTitle: string;
  status: AppliedJobStatus;
  applyUrl: string;
}

export interface SponsoredSlot {
  id: string;
  isFallback?: boolean;
  slotLocation: 'company_drawer' | 'hackathons_panel';
  sponsorName: string;
  headline: string;
  description: string;
  ctaText: string;
  targetUrl: string;
  targetRoles: string[];
  targetCities: string[];
}

export const FALLBACK_SPONSORED_SLOTS: SponsoredSlot[] = [
  {
    id: 'fallback-drawer-coursera-tech',
    isFallback: true,
    slotLocation: 'company_drawer',
    sponsorName: 'Coursera',
    headline: 'Earn Industry-Recognized Tech Certificates on Coursera',
    description:
      'Build job-ready skills in Full-Stack, AI/ML, Data Analytics & Cloud with courses from Google, Meta, IBM & AWS.',
    ctaText: 'Explore Coursera',
    targetUrl:
      'https://linksredirect.com/?cid=342842&source=linkkit&url=https%3A%2F%2Fwww.coursera.org%2F',
    targetRoles: ['Full Stack', 'Java Backend', 'AI/ML', 'Data Analytics'],
    targetCities: ['Hyderabad', 'Bengaluru', 'Pune', 'Chennai', 'NCR'],
  },
  {
    id: 'fallback-drawer-coursera-cloud',
    isFallback: true,
    slotLocation: 'company_drawer',
    sponsorName: 'Coursera',
    headline: 'Stand Out to Recruiters With Cloud & GenAI Certifications',
    description:
      'Hands-on Professional Certificates from Google Cloud, AWS & DeepLearning.AI trusted by top MNC & GCC hiring teams.',
    ctaText: 'View Certificates',
    targetUrl:
      'https://linksredirect.com/?cid=342842&source=linkkit&url=https%3A%2F%2Fwww.coursera.org%2F',
    targetRoles: ['Cloud / DevOps', 'AI/ML', 'Java Backend', 'Core Engineering'],
    targetCities: ['Hyderabad', 'Bengaluru', 'Pune', 'Mumbai'],
  },
  {
    id: 'fallback-hackathons-coursera',
    isFallback: true,
    slotLocation: 'hackathons_panel',
    sponsorName: 'Coursera',
    headline: 'Level Up Your AI, Cloud & Full-Stack Skills Before Your Next Hackathon',
    description:
      'Fast-track guided projects and specializations from top universities & tech leaders on Coursera.',
    ctaText: 'Start Learning',
    targetUrl:
      'https://linksredirect.com/?cid=342842&source=linkkit&url=https%3A%2F%2Fwww.coursera.org%2F',
    targetRoles: ['Full Stack', 'AI/ML'],
    targetCities: ['Hyderabad', 'Bengaluru', 'Global'],
  },
];

export async function signInWithGoogle(): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { error: 'Supabase Auth is not configured in this environment.' };
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  });
  return error ? { error: error.message } : {};
}

export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<{ user?: User | null; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { error: 'Supabase Auth is not configured in this environment.' };
  }
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: error.message };
  return { user: data.user };
}

export async function signUpWithEmailPassword(
  email: string,
  password: string,
  fullName: string
): Promise<{ user?: User | null; needsConfirmation?: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { error: 'Supabase Auth is not configured in this environment.' };
  }
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: window.location.origin,
    },
  });
  if (error) return { error: error.message };
  return {
    user: data.user,
    needsConfirmation: Boolean(data.user && !data.session),
  };
}

export async function signOutUser(): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  await supabase.auth.signOut();
}

export async function fetchUserProfile(userId: string): Promise<UserProfile | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data, error } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (error || !data) return null;
    return {
      id: data.id,
      fullName: data.full_name ?? '',
      email: data.email ?? '',
      avatarUrl: data.avatar_url ?? '',
      careerStatus: (data.career_status as CareerStatus | null) ?? null,
      graduationYear: typeof data.graduation_year === 'number' ? data.graduation_year : null,
      collegeOrCompany: data.college_or_company ?? '',
      degree: data.degree ?? '',
      preferredCities: Array.isArray(data.preferred_cities) ? data.preferred_cities : ['Hyderabad'],
      workMode: (data.work_mode as UserProfile['workMode']) ?? 'Any',
      skills: Array.isArray(data.skills) ? data.skills : [],
      targetRoles: Array.isArray(data.target_roles) ? data.target_roles : [],
      githubUrl: data.github_url ?? '',
      linkedinUrl: data.linkedin_url ?? '',
      resumeUrl: data.resume_url ?? '',
      consentRecruiterPool: Boolean(data.consent_recruiter_pool),
      consentJobAlerts: Boolean(data.consent_job_alerts),
      consentPartnerOffers: Boolean(data.consent_partner_offers),
      consentUpdatedAt: data.consent_updated_at ?? null,
    };
  } catch {
    return null;
  }
}

export async function upsertUserProfile(profile: UserProfile): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' };
  const nowIso = new Date().toISOString();
  const { error } = await supabase.from('user_profiles').upsert(
    {
      id: profile.id,
      full_name: profile.fullName,
      email: profile.email,
      avatar_url: profile.avatarUrl,
      career_status: profile.careerStatus,
      graduation_year: profile.graduationYear,
      college_or_company: profile.collegeOrCompany,
      degree: profile.degree,
      preferred_cities: profile.preferredCities,
      work_mode: profile.workMode,
      skills: profile.skills,
      target_roles: profile.targetRoles,
      github_url: profile.githubUrl,
      linkedin_url: profile.linkedinUrl,
      resume_url: profile.resumeUrl,
      consent_recruiter_pool: profile.consentRecruiterPool,
      consent_job_alerts: profile.consentJobAlerts,
      consent_partner_offers: profile.consentPartnerOffers,
      consent_updated_at: nowIso,
      updated_at: nowIso,
    },
    { onConflict: 'id' }
  );
  return error ? { error: error.message } : {};
}

export async function fetchCloudWatchlist(userId: string): Promise<Record<string, SavedCompanyEntry>> {
  if (!isSupabaseConfigured || !supabase) return {};
  try {
    const { data, error } = await supabase
      .from('user_saved_companies')
      .select('company_id, company_name, city, careers_url, created_at')
      .eq('user_id', userId);
    if (error || !data) return {};
    const out: Record<string, SavedCompanyEntry> = {};
    for (const row of data) {
      out[row.company_id] = {
        id: row.company_id,
        name: row.company_name || row.company_id,
        shortCode: (row.company_name || 'CO').slice(0, 2).toUpperCase(),
        sector: 'IT',
        industry: 'Saved Watchlist',
        city: row.city || 'Global',
        hub: row.city || 'Global',
        coordinates: [78.38, 17.44],
        careersUrl: row.careers_url || '',
        savedAt: row.created_at || new Date().toISOString(),
      };
    }
    return out;
  } catch {
    return {};
  }
}

export async function migrateLocalWatchlistToCloud(
  userId: string,
  localMap: Record<string, SavedCompanyEntry>
): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return false;
  const entries = Object.values(localMap);
  if (entries.length === 0) return true;
  try {
    const rows = entries.map((c) => ({
      user_id: userId,
      company_id: c.id,
      company_name: c.name,
      city: c.city,
      careers_url: c.careersUrl,
    }));
    const { error } = await supabase
      .from('user_saved_companies')
      .upsert(rows, { onConflict: 'user_id,company_id' });
    return !error;
  } catch {
    return false;
  }
}

export async function syncSavedCompanyToCloud(
  userId: string,
  company: CompanyRecord,
  isSaving: boolean
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  try {
    if (isSaving) {
      await supabase.from('user_saved_companies').upsert(
        {
          user_id: userId,
          company_id: company.id,
          company_name: company.name,
          city: company.city,
          careers_url: company.careersUrl,
        },
        { onConflict: 'user_id,company_id' }
      );
    } else {
      await supabase
        .from('user_saved_companies')
        .delete()
        .eq('user_id', userId)
        .eq('company_id', company.id);
    }
  } catch {
    // non-blocking
  }
}

export async function fetchAppliedJobs(userId: string): Promise<Record<string, AppliedJobRecord>> {
  if (!isSupabaseConfigured || !supabase) return {};
  try {
    const { data, error } = await supabase
      .from('user_applied_jobs')
      .select('job_id, company_id, job_title, status, apply_url')
      .eq('user_id', userId);
    if (error || !data) return {};
    const out: Record<string, AppliedJobRecord> = {};
    for (const row of data) {
      out[row.job_id] = {
        jobId: row.job_id,
        companyId: row.company_id,
        jobTitle: row.job_title,
        status: row.status as AppliedJobStatus,
        applyUrl: row.apply_url,
      };
    }
    return out;
  } catch {
    return {};
  }
}

export async function upsertAppliedJob(
  userId: string,
  job: AppliedJobRecord
): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return false;
  try {
    const { error } = await supabase.from('user_applied_jobs').upsert(
      {
        user_id: userId,
        job_id: job.jobId,
        company_id: job.companyId,
        job_title: job.jobTitle,
        status: job.status,
        apply_url: job.applyUrl,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,job_id' }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function fetchSponsoredSlots(
  slotLocation: 'company_drawer' | 'hackathons_panel'
): Promise<SponsoredSlot[]> {
  const fallbacks = FALLBACK_SPONSORED_SLOTS.filter((s) => s.slotLocation === slotLocation);
  if (!isSupabaseConfigured || !supabase) return fallbacks;
  try {
    const { data, error } = await supabase
      .from('sponsored_slots')
      .select(
        'id, slot_location, sponsor_name, headline, description, cta_text, target_url, target_roles, target_cities'
      )
      .eq('slot_location', slotLocation)
      .eq('is_active', true);
    if (error || !data || data.length === 0) return fallbacks;
    return data.map((row) => ({
      id: row.id,
      slotLocation: row.slot_location as 'company_drawer' | 'hackathons_panel',
      sponsorName: row.sponsor_name,
      headline: row.headline,
      description: row.description,
      ctaText: row.cta_text,
      targetUrl: row.target_url,
      targetRoles: Array.isArray(row.target_roles) ? row.target_roles : [],
      targetCities: Array.isArray(row.target_cities) ? row.target_cities : [],
    }));
  } catch {
    return fallbacks;
  }
}

/**
 * Selects the best contextual sponsor slot matching the active company's industry/city
 * or the logged-in user's target roles / preferred cities.
 */
export function selectContextualSponsorSlot(
  slots: SponsoredSlot[],
  context: {
    industry?: string;
    city?: string;
    targetRoles?: string[];
    preferredCities?: string[];
  }
): SponsoredSlot | null {
  if (slots.length === 0) return null;
  const targetRoles = (context.targetRoles ?? []).map((r) => r.toLowerCase());
  const targetCities = [
    ...(context.preferredCities ?? []),
    ...(context.city ? [context.city] : []),
  ].map((c) => c.toLowerCase());
  const industryLow = (context.industry ?? '').toLowerCase();

  let best = slots[0];
  let bestScore = -1;

  for (const slot of slots) {
    let score = 0;
    for (const r of slot.targetRoles) {
      const rl = r.toLowerCase();
      if (targetRoles.includes(rl)) score += 3;
      if (industryLow && (industryLow.includes(rl) || rl.includes(industryLow))) score += 2;
    }
    for (const c of slot.targetCities) {
      if (targetCities.includes(c.toLowerCase())) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = slot;
    }
  }
  return best;
}

/**
 * Bot-protected analytics logger: ONLY writes to `user_activity_events` for
 * authenticated users (matching strict RLS `to authenticated`).
 */
export function trackActivityEvent(payload: {
  userId?: string | null;
  eventType:
    | 'company_view'
    | 'apply_click'
    | 'website_click'
    | 'save_company'
    | 'search'
    | 'ad_click';
  companyId?: string;
  targetLabel?: string;
  city?: string;
  careerStatus?: string | null;
  meta?: Record<string, unknown>;
}): void {
  if (!isSupabaseConfigured || !supabase || !payload.userId) return;
  void supabase
    .from('user_activity_events')
    .insert({
      user_id: payload.userId,
      event_type: payload.eventType,
      company_id: payload.companyId ?? null,
      target_label: payload.targetLabel ?? null,
      city: payload.city ?? null,
      career_status: payload.careerStatus ?? null,
      meta: payload.meta ?? {},
    })
    .then(() => undefined, () => undefined);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function incrementSponsorMetric(
  slotId: string,
  metricType: 'impression' | 'click'
): void {
  if (!isSupabaseConfigured || !supabase || !UUID_RE.test(slotId)) return;
  void supabase
    .rpc('increment_sponsor_metric', { slot_id: slotId, metric_type: metricType })
    .then(() => undefined, () => undefined);
}
