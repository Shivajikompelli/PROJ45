-- ============================================================================
-- HireRadar — PostGIS Schema & Spatial RPC for Supabase
-- Tables: companies, job_intakes, tech_events, layoff_events
-- RPC:    get_companies_in_bounds
-- ============================================================================

-- 1. Enable PostGIS for geospatial indexing & bounding-box queries
create extension if not exists postgis;

-- 2. Custom enum types (idempotent)
do $$
begin
  if not exists (select 1 from pg_type where typname = 'company_sector') then
    create type public.company_sector as enum ('IT', 'Non-IT');
  end if;

  if not exists (select 1 from pg_type where typname = 'hiring_momentum') then
    create type public.hiring_momentum as enum ('Active Hiring', 'Selective', 'Caution');
  end if;

  if not exists (select 1 from pg_type where typname = 'intake_type') then
    create type public.intake_type as enum ('fresher', 'internship', 'walk_in', 'experienced');
  end if;

  if not exists (select 1 from pg_type where typname = 'layoff_severity') then
    create type public.layoff_severity as enum ('Low', 'Medium', 'High');
  end if;
end $$;

alter type public.intake_type add value if not exists 'walk_in';
alter type public.intake_type add value if not exists 'experienced';

-- 3. Core table: companies
create table if not exists public.companies (
  id text primary key,
  name text not null,
  short_code text not null check (char_length(short_code) <= 4),
  sector public.company_sector not null,
  industry text not null,
  city text not null,
  hub text not null,
  address text not null,
  location geography(Point, 4326) not null,
  headcount_india text not null default '',
  tier text not null default 'Tier-1 MNC',
  hiring_momentum public.hiring_momentum not null default 'Active Hiring',
  stability_status text not null default 'Stable', -- Stable / Watch / Hiring Freeze / Layoff Alert
  ats_provider text, -- greenhouse / lever / ashby / workday / smartrecruiters / amazon / eightfold
  ats_slug text,
  fresher_count integer not null default 0 check (fresher_count >= 0),
  intern_count integer not null default 0 check (intern_count >= 0),
  total_open_roles integer not null default 0 check (total_open_roles >= 0),
  website_url text not null default '',
  careers_url text not null default '',
  country_code text not null default 'IN',
  directory_source text not null default 'live_sync', -- live_sync | osm | wikidata | curated
  tagline text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_companies_location_gist
  on public.companies using gist (location);

create index if not exists idx_companies_sector
  on public.companies (sector);

create index if not exists idx_companies_city_hub
  on public.companies (city, hub);

-- 4. Table: job_intakes (Fresher, Internship, Walk-In, and Experienced roles)
create table if not exists public.job_intakes (
  id text primary key,
  company_id text not null references public.companies (id) on delete cascade,
  intake_type public.intake_type not null,
  title text not null,
  compensation text not null, -- e.g. '24 – 28 LPA' or '₹80,000 / mo'
  batch_or_duration text not null, -- e.g. '2025 / 2026' or '6 Months'
  work_mode text not null default 'Hybrid', -- Onsite / Hybrid / Remote
  ppo_chance text, -- High / Moderate / Performance-based (for internships)
  skills text[] not null default '{}',
  openings integer not null default 1 check (openings >= 0),
  posted_ago text not null default 'Recently',
  apply_url text not null default '',
  -- Deterministic deduplication & source provenance
  fingerprint text,
  source_tier text not null default 'ATS_DIRECT', -- ATS_DIRECT | WORKDAY_PORTAL | AGGREGATOR_API | LINKEDIN_GUEST
  source_list text[] not null default ARRAY['ATS_DIRECT']::text[],
  duplicate_hits integer not null default 0 check (duplicate_hits >= 0),
  -- Stale-job pruning & mark-and-sweep metadata
  last_seen_sync_id text,
  application_deadline timestamptz,
  is_active boolean not null default true,
  closed_at timestamptz,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- Idempotent column upgrades for existing deployments
alter table public.companies
  add column if not exists total_open_roles integer not null default 0,
  add column if not exists website_url text not null default '',
  add column if not exists country_code text not null default 'IN',
  add column if not exists directory_source text not null default 'live_sync';

alter table public.job_intakes
  add column if not exists fingerprint text,
  add column if not exists source_tier text not null default 'ATS_DIRECT',
  add column if not exists source_list text[] not null default ARRAY['ATS_DIRECT']::text[],
  add column if not exists duplicate_hits integer not null default 0,
  add column if not exists last_seen_sync_id text,
  add column if not exists application_deadline timestamptz,
  add column if not exists closed_at timestamptz,
  add column if not exists last_seen_at timestamptz not null default now();

create unique index if not exists idx_job_intakes_fingerprint
  on public.job_intakes (fingerprint)
  where fingerprint is not null;

create index if not exists idx_job_intakes_company_type
  on public.job_intakes (company_id, intake_type)
  where is_active = true;

create index if not exists idx_job_intakes_source_tier_active
  on public.job_intakes (source_tier, is_active);

-- Automatic company count sync trigger whenever job_intakes changes (incl. is_active flips)
create or replace function public.sync_company_role_counts()
returns trigger
language plpgsql
security definer
as $$
declare
  target_company_id text;
begin
  target_company_id := coalesce(new.company_id, old.company_id);

  update public.companies c
  set
    fresher_count = coalesce((
      select count(*)::integer
      from public.job_intakes ji
      where ji.company_id = target_company_id
        and ji.is_active = true
        and ji.intake_type in ('fresher', 'walk_in')
    ), 0),
    intern_count = coalesce((
      select count(*)::integer
      from public.job_intakes ji
      where ji.company_id = target_company_id
        and ji.is_active = true
        and ji.intake_type = 'internship'
    ), 0),
    total_open_roles = coalesce((
      select count(*)::integer
      from public.job_intakes ji
      where ji.company_id = target_company_id
        and ji.is_active = true
    ), 0),
    updated_at = now()
  where c.id = target_company_id;

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_job_intakes_sync_company_counts on public.job_intakes;
create trigger trg_job_intakes_sync_company_counts
after insert or update of is_active, intake_type, company_id or delete
on public.job_intakes
for each row
execute function public.sync_company_role_counts();

-- 5. Table: tech_events (Hackathons, Hiring Challenges & Tech Meetups)
create table if not exists public.tech_events (
  id text primary key,
  company_id text references public.companies (id) on delete cascade,
  name text not null,
  organization_name text not null default '',
  event_type text not null default 'Open Hackathon', -- Hiring Hackathon | Open Hackathon | Campus Drive | Tech Meetup
  prize_pool text not null default '',
  hiring_track boolean not null default false,
  deadline text not null default '',
  registration_deadline timestamptz,
  format text not null default 'Virtual',
  status text not null default 'Open', -- Open / Closing Soon / Upcoming
  is_online boolean not null default false,
  host_city text,
  country_code text not null default 'IN',
  themes text[] not null default '{}',
  fingerprint text,
  source_list text[] not null default ARRAY['DEVPOST']::text[],
  location geography(Point, 4326),
  register_url text not null default '',
  source_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.tech_events
  add column if not exists organization_name text not null default '',
  add column if not exists event_type text not null default 'Open Hackathon',
  add column if not exists registration_deadline timestamptz,
  add column if not exists is_online boolean not null default false,
  add column if not exists country_code text not null default 'IN',
  add column if not exists themes text[] not null default '{}',
  add column if not exists fingerprint text,
  add column if not exists source_list text[] not null default ARRAY['DEVPOST']::text[];

create unique index if not exists idx_tech_events_fingerprint
  on public.tech_events (fingerprint)
  where fingerprint is not null;

create index if not exists idx_tech_events_company
  on public.tech_events (company_id)
  where is_active = true;

create index if not exists idx_tech_events_location_gist
  on public.tech_events using gist (location);

create index if not exists idx_tech_events_active_online
  on public.tech_events (is_active, is_online, registration_deadline);

-- 6. Table: layoff_events (Workforce Reduction & Risk Signals)
create table if not exists public.layoff_events (
  id text primary key,
  company_id text not null references public.companies (id) on delete cascade,
  severity public.layoff_severity not null default 'Medium',
  event_date text not null,
  affected_units text not null,
  estimated_impact text not null,
  summary text not null,
  source text not null default 'Industry Tracker',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_layoff_events_company
  on public.layoff_events (company_id)
  where is_active = true;

-- 7. Row Level Security (public read-only access for radar clients)
alter table public.companies enable row level security;
alter table public.job_intakes enable row level security;
alter table public.tech_events enable row level security;
alter table public.layoff_events enable row level security;

drop policy if exists "Public read companies" on public.companies;
create policy "Public read companies"
  on public.companies for select
  using (true);

drop policy if exists "Public read job_intakes" on public.job_intakes;
create policy "Public read job_intakes"
  on public.job_intakes for select
  using (true);

drop policy if exists "Public read tech_events" on public.tech_events;
create policy "Public read tech_events"
  on public.tech_events for select
  using (true);

drop policy if exists "Public read layoff_events" on public.layoff_events;
create policy "Public read layoff_events"
  on public.layoff_events for select
  using (true);

-- 8. Spatial RPC: get_companies_in_bounds
-- Queries companies inside a MapLibre bounding box with aggregated signal counts
-- and optional sector / signal / search filters.
drop function if exists public.get_companies_in_bounds(
  double precision,
  double precision,
  double precision,
  double precision,
  text,
  boolean,
  boolean,
  boolean,
  boolean,
  text
);

create or replace function public.get_companies_in_bounds(
  min_lng double precision,
  min_lat double precision,
  max_lng double precision,
  max_lat double precision,
  sector_filter text default null,
  only_fresher boolean default false,
  only_internship boolean default false,
  only_hackathons boolean default false,
  only_layoffs boolean default false,
  search_query text default null
)
returns table (
  id text,
  name text,
  short_code text,
  sector public.company_sector,
  industry text,
  city text,
  hub text,
  hiring_momentum public.hiring_momentum,
  lng double precision,
  lat double precision,
  fresher_openings integer,
  fresher_role_count integer,
  experienced_count integer,
  internship_count integer,
  hackathon_count integer,
  layoff_count integer
)
language sql
stable
security invoker
as $$
  with bbox as (
    select st_makeenvelope(min_lng, min_lat, max_lng, max_lat, 4326) as geom
  ),
  company_metrics as (
    select
      c.id,
      c.name,
      c.short_code,
      c.sector,
      c.industry,
      c.city,
      c.hub,
      c.hiring_momentum,
      st_x(c.location::geometry) as lng,
      st_y(c.location::geometry) as lat,
      coalesce(
        (
          select sum(ji.openings)::integer
          from public.job_intakes ji
          where ji.company_id = c.id
            and ji.intake_type in ('fresher', 'walk_in')
            and ji.is_active = true
        ),
        0
      ) as fresher_openings,
      (
        select count(*)::integer
        from public.job_intakes ji
        where ji.company_id = c.id
          and ji.intake_type in ('fresher', 'walk_in')
          and ji.is_active = true
      ) as fresher_role_count,
      (
        select count(*)::integer
        from public.job_intakes ji
        where ji.company_id = c.id
          and ji.intake_type = 'experienced'
          and ji.is_active = true
      ) as experienced_count,
      (
        select count(*)::integer
        from public.job_intakes ji
        where ji.company_id = c.id
          and ji.intake_type = 'internship'
          and ji.is_active = true
      ) as internship_count,
      (
        select count(*)::integer
        from public.tech_events te
        where te.company_id = c.id
          and te.is_active = true
      ) as hackathon_count,
      (
        select count(*)::integer
        from public.layoff_events le
        where le.company_id = c.id
          and le.is_active = true
      ) as layoff_count
    from public.companies c
    cross join bbox
    where st_intersects(c.location::geometry, bbox.geom)
      and (sector_filter is null or sector_filter = 'All' or c.sector::text = sector_filter)
      and (
        search_query is null
        or btrim(search_query) = ''
        or c.name ilike '%' || btrim(search_query) || '%'
        or c.hub ilike '%' || btrim(search_query) || '%'
        or c.city ilike '%' || btrim(search_query) || '%'
        or c.industry ilike '%' || btrim(search_query) || '%'
        or exists (
          select 1
          from public.job_intakes ji
          where ji.company_id = c.id
            and ji.is_active = true
            and (
              ji.title ilike '%' || btrim(search_query) || '%'
              or array_to_string(ji.skills, ' ') ilike '%' || btrim(search_query) || '%'
            )
        )
        or exists (
          select 1
          from public.tech_events te
          where te.company_id = c.id
            and te.is_active = true
            and te.name ilike '%' || btrim(search_query) || '%'
        )
      )
  )
  select
    cm.id,
    cm.name,
    cm.short_code,
    cm.sector,
    cm.industry,
    cm.city,
    cm.hub,
    cm.hiring_momentum,
    cm.lng,
    cm.lat,
    cm.fresher_openings,
    cm.fresher_role_count,
    cm.experienced_count,
    cm.internship_count,
    cm.hackathon_count,
    cm.layoff_count
  from company_metrics cm
  where (not only_fresher or cm.fresher_role_count > 0)
    and (not only_internship or cm.internship_count > 0)
    and (not only_hackathons or cm.hackathon_count > 0)
    and (not only_layoffs or cm.layoff_count > 0);
$$;

grant execute on function public.get_companies_in_bounds(
  double precision,
  double precision,
  double precision,
  double precision,
  text,
  boolean,
  boolean,
  boolean,
  boolean,
  text
) to anon, authenticated;

-- 9. Crowd-Powered Global Auto-Caching RPC: cache_global_company
-- Safely persists worldwide companies discovered via live Wikidata/OSM search
-- into public.companies without exposing the service_role key.
create or replace function public.cache_global_company(
  p_id text,
  p_name text,
  p_short_code text,
  p_sector text,
  p_industry text,
  p_city text,
  p_hub text,
  p_address text,
  p_lng double precision,
  p_lat double precision,
  p_headcount text default 'Global Company',
  p_website_url text default '',
  p_careers_url text default '',
  p_country_code text default 'GL',
  p_tagline text default '',
  p_ats_provider text default null,
  p_ats_slug text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sector public.company_sector;
  v_short text;
begin
  if p_id is null or left(p_id, 7) <> 'global-' or char_length(p_id) > 80 then
    return false;
  end if;

  if p_name is null or btrim(p_name) = '' or char_length(p_name) > 120 then
    return false;
  end if;

  if p_lng is null or p_lat is null or p_lng < -180 or p_lng > 180 or p_lat < -90 or p_lat > 90 then
    return false;
  end if;

  v_sector := case when p_sector = 'Non-IT' then 'Non-IT'::public.company_sector else 'IT'::public.company_sector end;
  v_short := upper(left(coalesce(nullif(btrim(p_short_code), ''), 'CO'), 4));

  insert into public.companies (
    id,
    name,
    short_code,
    sector,
    industry,
    city,
    hub,
    address,
    location,
    headcount_india,
    tier,
    hiring_momentum,
    stability_status,
    ats_provider,
    ats_slug,
    website_url,
    careers_url,
    country_code,
    directory_source,
    tagline
  )
  values (
    p_id,
    btrim(p_name),
    v_short,
    v_sector,
    coalesce(nullif(btrim(p_industry), ''), 'Global Enterprise'),
    coalesce(nullif(btrim(p_city), ''), 'Global'),
    coalesce(nullif(btrim(p_hub), ''), 'Global HQ'),
    coalesce(nullif(btrim(p_address), ''), btrim(p_name)),
    st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography,
    coalesce(nullif(btrim(p_headcount), ''), 'Global Company'),
    'Global Directory',
    'Selective'::public.hiring_momentum,
    'Stable',
    nullif(btrim(coalesce(p_ats_provider, '')), ''),
    nullif(btrim(coalesce(p_ats_slug, '')), ''),
    coalesce(btrim(p_website_url), ''),
    coalesce(btrim(p_careers_url), ''),
    upper(left(coalesce(nullif(btrim(p_country_code), ''), 'GL'), 2)),
    'crowd_cached',
    coalesce(btrim(p_tagline), '')
  )
  on conflict (id) do update set
    website_url = coalesce(nullif(excluded.website_url, ''), public.companies.website_url),
    careers_url = coalesce(nullif(excluded.careers_url, ''), public.companies.careers_url),
    ats_provider = coalesce(excluded.ats_provider, public.companies.ats_provider),
    ats_slug = coalesce(excluded.ats_slug, public.companies.ats_slug),
    updated_at = now();

  return true;
end;
$$;

grant execute on function public.cache_global_company(
  text, text, text, text, text, text, text, text,
  double precision, double precision, text, text, text, text, text, text, text
) to anon, authenticated;
