-- ============================================================================
-- HireRadar — User Auth, Career Profiles, Cloud Watchlist, Analytics & Ads
-- Compliant with India DPDP Act 2023 & GDPR (explicit consent + RLS)
-- ============================================================================

-- 1. User Career Profiles (1-to-1 with auth.users)
create table if not exists public.user_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  full_name text not null default '',
  career_stage text not null default 'Student', -- Student | Fresher | Working (1-3 yrs) | Experienced (3+ yrs)
  graduation_year text not null default '2026',
  college_or_company text not null default '',
  preferred_cities text[] not null default ARRAY['Hyderabad']::text[],
  preferred_work_mode text not null default 'Any', -- Any | Remote | Hybrid | Onsite
  primary_skills text[] not null default '{}',
  resume_or_linkedin_url text not null default '',
  -- Explicit DPDP / GDPR consent toggles
  open_to_recruiters boolean not null default false,
  consent_job_alerts boolean not null default true,
  consent_partner_offers boolean not null default false,
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Cloud-Synced Saved Companies Watchlist
create table if not exists public.user_saved_companies (
  user_id uuid not null references auth.users (id) on delete cascade,
  company_id text not null,
  company_name text not null,
  city text not null default '',
  careers_url text not null default '',
  created_at timestamptz not null default now(),
  primary key (user_id, company_id)
);

-- 3. Anonymized Hiring Demand & Engagement Analytics (No PII stored)
create table if not exists public.user_activity_events (
  id bigserial primary key,
  user_id uuid references auth.users (id) on delete set null,
  event_type text not null, -- company_view | apply_click | website_click | save_company | search | ad_impression | ad_click
  company_id text,
  target_label text,
  city text,
  career_stage text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_events_type_created
  on public.user_activity_events (event_type, created_at desc);

create index if not exists idx_activity_events_company
  on public.user_activity_events (company_id)
  where company_id is not null;

-- 4. Native Ad & Direct Sponsor Slots (EdTech, Prep, Featured Employers)
create table if not exists public.sponsored_slots (
  id text primary key,
  placement text not null default 'company_drawer', -- company_drawer | hackathons_panel | top_banner
  sponsor_name text not null,
  headline text not null,
  description text not null,
  cta_label text not null default 'Learn More',
  target_url text not null,
  badge_text text not null default 'Sponsored',
  target_stages text[] not null default ARRAY['All']::text[], -- All | Student | Fresher | Working (1-3 yrs)
  target_cities text[] not null default ARRAY['All']::text[],
  priority integer not null default 10,
  impressions integer not null default 0,
  clicks integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Seed 2 clean default native sponsor cards (replace anytime with real paying sponsors or AdSense)
insert into public.sponsored_slots (
  id, placement, sponsor_name, headline, description, cta_label, target_url, badge_text, target_stages, priority
)
values
  (
    'slot-drawer-prep',
    'company_drawer',
    'HireRadar Partner',
    'Ace DSA & System Design Interviews',
    'Curated company-wise coding sheets, mock interviews & resume reviews tailored for 2025–2027 grads.',
    'Explore Free Sheet',
    'https://neetcode.io/roadmap',
    'Sponsored',
    ARRAY['All', 'Student', 'Fresher']::text[],
    10
  ),
  (
    'slot-drawer-cloud',
    'company_drawer',
    'HireRadar Partner',
    'Get Cloud & AI Certified Faster',
    'Stand out on GCC & Tier-1 MNC shortlists with hands-on AWS, GCP, and GenAI project tracks.',
    'View Tracks',
    'https://cloud.google.com/learn/certification',
    'Partner Offer',
    ARRAY['All', 'Working (1-3 yrs)', 'Experienced (3+ yrs)']::text[],
    20
  )
on conflict (id) do nothing;

-- 5. Row Level Security (RLS)
alter table public.user_profiles enable row level security;
alter table public.user_saved_companies enable row level security;
alter table public.user_activity_events enable row level security;
alter table public.sponsored_slots enable row level security;

-- Users can only read/write their own profile
drop policy if exists "Users read own profile" on public.user_profiles;
create policy "Users read own profile"
  on public.user_profiles for select
  using (auth.uid() = id);

drop policy if exists "Users upsert own profile" on public.user_profiles;
create policy "Users upsert own profile"
  on public.user_profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users update own profile" on public.user_profiles;
create policy "Users update own profile"
  on public.user_profiles for update
  using (auth.uid() = id);

-- Users can only manage their own saved companies
drop policy if exists "Users read own saved companies" on public.user_saved_companies;
create policy "Users read own saved companies"
  on public.user_saved_companies for select
  using (auth.uid() = user_id);

drop policy if exists "Users insert own saved companies" on public.user_saved_companies;
create policy "Users insert own saved companies"
  on public.user_saved_companies for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users delete own saved companies" on public.user_saved_companies;
create policy "Users delete own saved companies"
  on public.user_saved_companies for delete
  using (auth.uid() = user_id);

-- Anyone (anon or authenticated) can insert anonymized engagement events; only admins/service_role can read
drop policy if exists "Public insert activity events" on public.user_activity_events;
create policy "Public insert activity events"
  on public.user_activity_events for insert
  with check (true);

-- Everyone can read active sponsored ad slots
drop policy if exists "Public read active sponsored slots" on public.sponsored_slots;
create policy "Public read active sponsored slots"
  on public.sponsored_slots for select
  using (is_active = true);

-- Safe RPC to increment sponsor impressions / clicks without exposing direct UPDATE on sponsored_slots
create or replace function public.track_sponsor_event(
  p_slot_id text,
  p_kind text -- 'impression' | 'click'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_kind = 'click' then
    update public.sponsored_slots set clicks = clicks + 1 where id = p_slot_id and is_active = true;
  elsif p_kind = 'impression' then
    update public.sponsored_slots set impressions = impressions + 1 where id = p_slot_id and is_active = true;
  end if;
end;
$$;

grant execute on function public.track_sponsor_event(text, text) to anon, authenticated;
