import type { User } from '@supabase/supabase-js';
import type { CompanyRecord } from '../types/company';
import { isSupabaseConfigured, supabase } from './supabase';

export type CareerStage =
  | 'Student'
  | 'Fresher'
  | 'Working (1-3 yrs)'
  | 'Experienced (3+ yrs)';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  careerStage: CareerStage;
  graduationYear: string;
  collegeOrCompany: string;
  preferredCities: string[];
  preferredWorkMode: 'Any' | 'Remote' | 'Hybrid' | 'Onsite';
  primarySkills: string[];
  resumeOrLinkedinUrl: string;
  openToRecruiters: boolean;
  consentJobAlerts: boolean;
  consentPartnerOffers: boolean;
  onboardingCompleted: boolean;
}

export interface SponsoredSlot {
  id: string;
  placement: string;
  sponsorName: string;
  headline: string;
  description: string;
  ctaLabel: string;
  targetUrl: string;
  badgeText: string;
  targetStages: string[];
}

export const FALLBACK_SPONSORED_SLOTS: SponsoredSlot[] = [
  {
    id: 'slot-drawer-prep',
    placement: 'company_drawer',
    sponsorName: 'HireRadar Partner',
    headline: 'Ace DSA & System Design Interviews',
    description:
      'Curated company-wise coding sheets, mock interviews & resume reviews tailored for 2025–2027 grads.',
    ctaLabel: 'Explore Free Sheet',
    targetUrl: 'https://neetcode.io/roadmap',
    badgeText: 'Sponsored',
    targetStages: ['All', 'Student', 'Fresher'],
  },
  {
    id: 'slot-drawer-cloud',
    placement: 'company_drawer',
    sponsorName: 'HireRadar Partner',
    headline: 'Get Cloud & AI Certified Faster',
    description:
      'Stand out on GCC & Tier-1 MNC shortlists with hands-on AWS, GCP, and GenAI project tracks.',
    ctaLabel: 'View Tracks',
    targetUrl: 'https://cloud.google.com/learn/certification',
    badgeText: 'Partner Offer',
    targetStages: ['All', 'Working (1-3 yrs)', 'Experienced (3+ yrs)'],
  },
];

export async function signInWithGoogle(): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { error: 'Supabase Auth is not configured.' };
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
    return { error: 'Supabase Auth is not configured.' };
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
    return { error: 'Supabase Auth is not configured.' };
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
      email: data.email ?? '',
      fullName: data.full_name ?? '',
      careerStage: (data.career_stage as CareerStage) ?? 'Student',
      graduationYear: data.graduation_year ?? '2026',
      collegeOrCompany: data.college_or_company ?? '',
      preferredCities: Array.isArray(data.preferred_cities) ? data.preferred_cities : ['Hyderabad'],
      preferredWorkMode: data.preferred_work_mode ?? 'Any',
      primarySkills: Array.isArray(data.primary_skills) ? data.primary_skills : [],
      resumeOrLinkedinUrl: data.resume_or_linkedin_url ?? '',
      openToRecruiters: Boolean(data.open_to_recruiters),
      consentJobAlerts: data.consent_job_alerts !== false,
      consentPartnerOffers: Boolean(data.consent_partner_offers),
      onboardingCompleted: Boolean(data.onboarding_completed),
    };
  } catch {
    return null;
  }
}

export async function upsertUserProfile(profile: UserProfile): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase not configured.' };
  const { error } = await supabase.from('user_profiles').upsert(
    {
      id: profile.id,
      email: profile.email,
      full_name: profile.fullName,
      career_stage: profile.careerStage,
      graduation_year: profile.graduationYear,
      college_or_company: profile.collegeOrCompany,
      preferred_cities: profile.preferredCities,
      preferred_work_mode: profile.preferredWorkMode,
      primary_skills: profile.primarySkills,
      resume_or_linkedin_url: profile.resumeOrLinkedinUrl,
      open_to_recruiters: profile.openToRecruiters,
      consent_job_alerts: profile.consentJobAlerts,
      consent_partner_offers: profile.consentPartnerOffers,
      onboarding_completed: true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  return error ? { error: error.message } : {};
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

export async function fetchSponsoredSlots(placement = 'company_drawer'): Promise<SponsoredSlot[]> {
  if (!isSupabaseConfigured || !supabase) return FALLBACK_SPONSORED_SLOTS;
  try {
    const { data, error } = await supabase
      .from('sponsored_slots')
      .select('*')
      .eq('placement', placement)
      .eq('is_active', true)
      .order('priority', { ascending: true });
    if (error || !data || data.length === 0) return FALLBACK_SPONSORED_SLOTS;
    return data.map((row) => ({
      id: row.id,
      placement: row.placement,
      sponsorName: row.sponsor_name,
      headline: row.headline,
      description: row.description,
      ctaLabel: row.cta_label,
      targetUrl: row.target_url,
      badgeText: row.badge_text,
      targetStages: Array.isArray(row.target_stages) ? row.target_stages : ['All'],
    }));
  } catch {
    return FALLBACK_SPONSORED_SLOTS;
  }
}

export function trackActivityEvent(payload: {
  userId?: string | null;
  eventType:
    | 'company_view'
    | 'apply_click'
    | 'website_click'
    | 'save_company'
    | 'search'
    | 'ad_impression'
    | 'ad_click';
  companyId?: string;
  targetLabel?: string;
  city?: string;
  careerStage?: string;
  meta?: Record<string, unknown>;
}): void {
  if (!isSupabaseConfigured || !supabase) return;
  void supabase
    .from('user_activity_events')
    .insert({
      user_id: payload.userId ?? null,
      event_type: payload.eventType,
      company_id: payload.companyId ?? null,
      target_label: payload.targetLabel ?? null,
      city: payload.city ?? null,
      career_stage: payload.careerStage ?? null,
      meta: payload.meta ?? {},
    })
    .then(() => undefined, () => undefined);
}

export function trackSponsorMetric(slotId: string, kind: 'impression' | 'click'): void {
  if (!isSupabaseConfigured || !supabase) return;
  void supabase
    .rpc('track_sponsor_event', { p_slot_id: slotId, p_kind: kind })
    .then(() => undefined, () => undefined);
}
