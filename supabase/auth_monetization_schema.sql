-- ============================================================================
-- HireRadar — Production Auth, DPDP-Compliant Profiles, Watchlist, Applied Jobs,
-- Bot-Protected Analytics, and Contextual Sponsor / Ad Layer
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. User Career Profiles (1-to-1 with auth.users, auto-created via trigger)
create table if not exists public.user_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  avatar_url text not null default '',
  career_status text check (career_status in ('student', 'fresher', 'experienced')), -- NULL triggers 2-step onboarding once
  graduation_year integer check (graduation_year between 2010 and 2035),
  college_or_company text not null default '',
  degree text not null default '',
  preferred_cities text[] not null default ARRAY['Hyderabad']::text[],
  work_mode text not null default 'Any' check (work_mode in ('Onsite', 'Hybrid', 'Remote', 'Any')),
  skills text[] not null default '{}',
  target_roles text[] not null default '{}',
  github_url text not null default '',
  linkedin_url text not null default '',
  resume_url text not null default '',
  -- Unbundled DPDP Act 2023 / GDPR opt-in consents (all default FALSE)
  consent_recruiter_pool boolean not null default false,
  consent_job_alerts boolean not null default false,
  consent_partner_offers boolean not null default false,
  consent_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Idempotent upgrades if table already exists from an earlier version
alter table public.user_profiles
  add column if not exists avatar_url text not null default '',
  add column if not exists career_status text,
  add column if not exists degree text not null default '',
  add column if not exists work_mode text not null default 'Any',
  add column if not exists skills text[] not null default '{}',
  add column if not exists target_roles text[] not null default '{}',
  add column if not exists github_url text not null default '',
  add column if not exists linkedin_url text not null default '',
  add column if not exists resume_url text not null default '',
  add column if not exists consent_recruiter_pool boolean not null default false,
  add column if not exists consent_job_alerts boolean not null default false,
  add column if not exists consent_partner_offers boolean not null default false,
  add column if not exists consent_updated_at timestamptz;

-- Auto-create user_profiles row on auth.users insert
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_auth_user_create_profile on auth.users;
create trigger trg_auth_user_create_profile
after insert on auth.users
for each row
execute function public.handle_new_auth_user();

-- 2. Cloud-Synced Saved Companies Watchlist
create table if not exists public.user_saved_companies (
  user_id uuid not null references auth.users (id) on delete cascade,
  company_id text not null,
  company_name text not null default '',
  city text not null default '',
  careers_url text not null default '',
  created_at timestamptz not null default now(),
  primary key (user_id, company_id)
);

-- 3. Cloud-Synced Applied Jobs Tracker
create table if not exists public.user_applied_jobs (
  user_id uuid not null references auth.users (id) on delete cascade,
  job_id text not null,
  company_id text not null,
  job_title text not null default '',
  status text not null default 'applied' check (status in ('saved', 'applied', 'interviewing', 'rejected')),
  apply_url text not null default '',
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (user_id, job_id)
);

create index if not exists idx_user_applied_jobs_user
  on public.user_applied_jobs (user_id, updated_at desc);

-- 4. Bot-Protected Activity Analytics (Authenticated users only; NO anon open INSERT)
create table if not exists public.user_activity_events (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  event_type text not null, -- company_view | apply_click | website_click | save_company | search | ad_click
  company_id text,
  target_label text,
  city text,
  career_status text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_events_type_created
  on public.user_activity_events (event_type, created_at desc);

create index if not exists idx_activity_events_company
  on public.user_activity_events (company_id)
  where company_id is not null;

-- 5. Sponsored Pin Boosts on companies & tech_events
alter table public.companies
  add column if not exists is_sponsored boolean not null default false,
  add column if not exists sponsor_badge_text text;

alter table public.tech_events
  add column if not exists is_sponsored boolean not null default false,
  add column if not exists sponsor_badge_text text;

-- 6. Contextual Sponsored Slots (company_drawer & hackathons_panel)
drop table if exists public.sponsored_slots cascade;

create table public.sponsored_slots (
  id uuid primary key default gen_random_uuid(),
  slot_location text not null check (slot_location in ('company_drawer', 'hackathons_panel')),
  sponsor_name text not null,
  headline text not null,
  description text not null,
  cta_text text not null default 'Learn More',
  target_url text not null,
  target_roles text[] not null default '{}',
  target_cities text[] not null default '{}',
  impressions_count integer not null default 0 check (impressions_count >= 0),
  clicks_count integer not null default 0 check (clicks_count >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_sponsored_slots_active_loc
  on public.sponsored_slots (slot_location, is_active);

-- Seed starter affiliate/sponsor cards (replace anytime in Supabase with paying sponsors)
insert into public.sponsored_slots (
  slot_location, sponsor_name, headline, description, cta_text, target_url, target_roles, target_cities
)
values
  (
    'company_drawer',
    'NeetCode & Prep Partner',
    'Master DSA & System Design for 2026 Interviews',
    'Company-tagged coding patterns, system design roadmaps, and mock interviews for Tier-1 MNC & GCC roles.',
    'Start Free Roadmap',
    'https://neetcode.io/roadmap',
    ARRAY['Full Stack', 'Java Backend', 'AI/ML', 'Data Analytics']::text[],
    ARRAY['Hyderabad', 'Bengaluru', 'Pune', 'Chennai', 'NCR']::text[]
  ),
  (
    'company_drawer',
    'Cloud Career Partner',
    'Get AWS / GCP Certified & Boost Shortlists',
    'Hands-on cloud architecture and GenAI skill badges recognized by Hyderabad & Bengaluru GCC recruiters.',
    'Explore Certifications',
    'https://cloud.google.com/learn/certification',
    ARRAY['Cloud / DevOps', 'AI/ML', 'Java Backend']::text[],
    ARRAY['Hyderabad', 'Bengaluru', 'Pune', 'Mumbai']::text[]
  ),
  (
    'hackathons_panel',
    'Hackathon Prep Partner',
    'Build Winning AI & Full-Stack Hackathon Prototypes',
    'Starter templates, API credits, and pitch checklists used by winning teams on Devpost & Unstop.',
    'Get Starter Kit',
    'https://github.com/trending',
    ARRAY['Full Stack', 'AI/ML']::text[],
    ARRAY['Hyderabad', 'Bengaluru', 'Global']::text[]
  );

-- 7. Strict Row Level Security (RLS)
alter table public.user_profiles enable row level security;
alter table public.user_saved_companies enable row level security;
alter table public.user_applied_jobs enable row level security;
alter table public.user_activity_events enable row level security;
alter table public.sponsored_slots enable row level security;

-- user_profiles: strict owner CRUD
drop policy if exists "Users read own profile" on public.user_profiles;
create policy "Users read own profile"
  on public.user_profiles for select
  using (auth.uid() = id);

drop policy if exists "Users insert own profile" on public.user_profiles;
create policy "Users insert own profile"
  on public.user_profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users update own profile" on public.user_profiles;
create policy "Users update own profile"
  on public.user_profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- user_saved_companies: strict owner CRUD
drop policy if exists "Users manage own saved companies" on public.user_saved_companies;
create policy "Users manage own saved companies"
  on public.user_saved_companies for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- user_applied_jobs: strict owner CRUD
drop policy if exists "Users manage own applied jobs" on public.user_applied_jobs;
create policy "Users manage own applied jobs"
  on public.user_applied_jobs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- user_activity_events: AUTHENTICATED ONLY insert (blocks anonymous bot spam)
drop policy if exists "Public insert activity events" on public.user_activity_events;
drop policy if exists "Authenticated insert own activity events" on public.user_activity_events;
create policy "Authenticated insert own activity events"
  on public.user_activity_events for insert
  to authenticated
  with check (auth.uid() = user_id);

-- sponsored_slots: public read active only; NO direct public write
drop policy if exists "Public read active sponsored slots" on public.sponsored_slots;
create policy "Public read active sponsored slots"
  on public.sponsored_slots for select
  using (is_active = true);

-- 8. Safe Metric Increment RPC for Sponsored Slots (prevents direct row tampering)
create or replace function public.increment_sponsor_metric(
  slot_id uuid,
  metric_type text -- 'impression' | 'click'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if metric_type = 'click' then
    update public.sponsored_slots
    set clicks_count = clicks_count + 1
    where id = slot_id and is_active = true;
  elsif metric_type = 'impression' then
    update public.sponsored_slots
    set impressions_count = impressions_count + 1
    where id = slot_id and is_active = true;
  end if;
end;
$$;

grant execute on function public.increment_sponsor_metric(uuid, text) to anon, authenticated;
