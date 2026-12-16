import { useCallback, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  fetchAppliedJobs,
  fetchCloudWatchlist,
  fetchUserProfile,
  migrateLocalWatchlistToCloud,
  signOutUser,
  syncSavedCompanyToCloud,
  trackActivityEvent,
  upsertAppliedJob,
  type AppliedJobRecord,
  type UserProfile,
} from '../lib/authService';
import {
  clearSavedCompaniesLocal,
  loadSavedCompanies,
  persistSavedCompanies,
  toSavedEntry,
  type SavedCompanyEntry,
} from '../lib/savedCompanies';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { CompanyRecord } from '../types/company';

function buildDefaultProfile(user: User): UserProfile {
  return {
    id: user.id,
    fullName: (user.user_metadata?.full_name as string) || user.email?.split('@')[0] || '',
    email: user.email ?? '',
    avatarUrl: (user.user_metadata?.avatar_url as string) || '',
    careerStatus: null,
    graduationYear: 2026,
    collegeOrCompany: '',
    degree: '',
    preferredCities: ['Hyderabad'],
    workMode: 'Any',
    skills: [],
    targetRoles: [],
    githubUrl: '',
    linkedinUrl: '',
    resumeUrl: '',
    consentRecruiterPool: false,
    consentJobAlerts: false,
    consentPartnerOffers: false,
    consentUpdatedAt: null,
  };
}

export function useAuthProfile() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [savedCompanies, setSavedCompanies] = useState<Record<string, SavedCompanyEntry>>(() =>
    loadSavedCompanies()
  );
  const [appliedJobs, setAppliedJobs] = useState<Record<string, AppliedJobRecord>>({});
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let active = true;

    const loadUserAndProfile = async (user: User | null) => {
      if (!active) return;
      setAuthUser(user);
      if (!user) {
        setUserProfile(null);
        setAppliedJobs({});
        return;
      }

      const localWatchlist = loadSavedCompanies();
      if (Object.keys(localWatchlist).length > 0) {
        const migrated = await migrateLocalWatchlistToCloud(user.id, localWatchlist);
        if (migrated) clearSavedCompaniesLocal();
      }

      const [existingProfile, cloudWatchlist, cloudApplied] = await Promise.all([
        fetchUserProfile(user.id),
        fetchCloudWatchlist(user.id),
        fetchAppliedJobs(user.id),
      ]);

      if (!active) return;
      setSavedCompanies((prev) => ({ ...prev, ...cloudWatchlist }));
      setAppliedJobs(cloudApplied);

      if (existingProfile) {
        setUserProfile(existingProfile);
        if (existingProfile.careerStatus === null) {
          setIsProfileOpen(true);
        }
      } else {
        setUserProfile(buildDefaultProfile(user));
        setIsProfileOpen(true);
      }
    };

    supabase.auth.getUser().then(({ data }) => {
      void loadUserAndProfile(data.user ?? null);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      void loadUserAndProfile(session?.user ?? null);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
    setAuthUser(null);
    setUserProfile(null);
    setAppliedJobs({});
  }, []);

  const handleToggleSaveCompany = useCallback(
    (company: CompanyRecord) => {
      if (isSupabaseConfigured && !authUser) {
        setIsAuthOpen(true);
        return;
      }
      setSavedCompanies((prev) => {
        const next = { ...prev };
        const isSaving = !next[company.id];
        if (isSaving) {
          next[company.id] = toSavedEntry(company);
        } else {
          delete next[company.id];
        }
        if (authUser) {
          void syncSavedCompanyToCloud(authUser.id, company, isSaving);
        } else {
          persistSavedCompanies(next);
        }
        trackActivityEvent({
          userId: authUser?.id,
          eventType: 'save_company',
          companyId: company.id,
          targetLabel: isSaving ? 'save' : 'unsave',
          city: company.city,
          careerStatus: userProfile?.careerStatus,
        });
        return next;
      });
    },
    [authUser, userProfile?.careerStatus]
  );

  const handleTrackApplied = useCallback(
    (job: AppliedJobRecord) => {
      if (isSupabaseConfigured && !authUser) {
        setIsAuthOpen(true);
        return;
      }
      setAppliedJobs((prev) => ({ ...prev, [job.jobId]: job }));
      if (authUser) {
        void upsertAppliedJob(authUser.id, job);
      }
    },
    [authUser]
  );

  return {
    authUser,
    userProfile,
    setUserProfile,
    savedCompanies,
    appliedJobs,
    isAuthOpen,
    setIsAuthOpen,
    isProfileOpen,
    setIsProfileOpen,
    handleSignOut,
    handleToggleSaveCompany,
    handleTrackApplied,
  };
}
