-- ============================================================================
-- HireRadar — Phase 1: Data Accuracy, Freshness, Pagination & Broken Link Reports
-- REVIEW BEFORE RUNNING IN SUPABASE SQL EDITOR (backup taken first).
-- ============================================================================

begin;

-- 1. Freshness, Verification & Location Confirmation columns on job_intakes
alter table public.job_intakes
  add column if not exists posted_at timestamptz,
  add column if not exists last_checked_at timestamptz,
  add column if not exists check_status text not null default 'unchecked',
  add column if not exists location_confirmed boolean not null default true,
  add column if not exists raw_location text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'job_intakes_check_status_chk'
  ) then
    alter table public.job_intakes
      add constraint job_intakes_check_status_chk
      check (check_status in ('unchecked', 'verified', 'uncheckable', 'closed'));
  end if;
end $$;

create index if not exists idx_job_intakes_reaper_check
  on public.job_intakes (is_active, last_checked_at asc nulls first);

create index if not exists idx_job_intakes_location_confirmed
  on public.job_intakes (is_active, location_confirmed);

-- 2. Broken Link Reports table + safe RPC (supports guests & signed-in users)
create table if not exists public.broken_link_reports (
  id uuid primary key default gen_random_uuid(),
  job_id text not null,
  company_id text not null,
  job_title text not null,
  apply_url text,
  reason text not null default 'broken_link',
  reporter_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_broken_link_reports_job_id
  on public.broken_link_reports (job_id, created_at desc);

alter table public.broken_link_reports enable row level security;

-- Users can never read other users' reports; writes go through report_broken_link RPC
drop policy if exists "broken_link_reports_no_public_select" on public.broken_link_reports;
create policy "broken_link_reports_no_public_select"
  on public.broken_link_reports
  for select
  using (false);

create or replace function public.report_broken_link(
  p_job_id text,
  p_company_id text,
  p_job_title text,
  p_apply_url text default null,
  p_reason text default 'broken_link'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  insert into public.broken_link_reports (
    job_id, company_id, job_title, apply_url, reason, reporter_user_id
  )
  values (
    left(coalesce(p_job_id, ''), 120),
    left(coalesce(p_company_id, ''), 120),
    left(coalesce(p_job_title, ''), 240),
    left(coalesce(p_apply_url, ''), 1000),
    left(coalesce(p_reason, 'broken_link'), 80),
    auth.uid()
  )
  returning id into v_id;

  return v_id;
end;
$$;

grant execute on function public.report_broken_link(text, text, text, text, text)
  to anon, authenticated;

-- 3. Paginated get_companies_in_bounds RPC (fixes Supabase PostgREST 1,000-row cap)
--    Also excludes unconfirmed-location placeholder companies from map pins.
drop function if exists public.get_companies_in_bounds(
  double precision, double precision, double precision, double precision,
  text, boolean, boolean, boolean, boolean, text, integer, integer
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
  search_query text default null,
  max_results integer default 1000,
  p_offset integer default 0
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
      c.country_code,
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
            and coalesce(ji.location_confirmed, true) = true
        ),
        0
      ) as fresher_openings,
      (
        select count(*)::integer
        from public.job_intakes ji
        where ji.company_id = c.id
          and ji.intake_type in ('fresher', 'walk_in')
          and ji.is_active = true
          and coalesce(ji.location_confirmed, true) = true
      ) as fresher_role_count,
      (
        select count(*)::integer
        from public.job_intakes ji
        where ji.company_id = c.id
          and ji.intake_type = 'experienced'
          and ji.is_active = true
          and coalesce(ji.location_confirmed, true) = true
      ) as experienced_count,
      (
        select count(*)::integer
        from public.job_intakes ji
        where ji.company_id = c.id
          and ji.intake_type = 'internship'
          and ji.is_active = true
          and coalesce(ji.location_confirmed, true) = true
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
      and lower(coalesce(c.city, '')) <> 'location unconfirmed'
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
  ),
  filtered as (
    select
      cm.*,
      row_number() over (
        partition by coalesce(nullif(cm.country_code, ''), 'GL')
        order by
          (cm.fresher_role_count + cm.experienced_count + cm.internship_count) desc,
          cm.layoff_count desc,
          cm.hackathon_count desc,
          cm.name asc
      ) as country_rank
    from company_metrics cm
    where (not only_fresher or cm.fresher_role_count > 0)
      and (not only_internship or cm.internship_count > 0)
      and (not only_hackathons or cm.hackathon_count > 0)
      and (not only_layoffs or cm.layoff_count > 0)
  )
  select
    f.id,
    f.name,
    f.short_code,
    f.sector,
    f.industry,
    f.city,
    f.hub,
    f.hiring_momentum,
    f.lng,
    f.lat,
    f.fresher_openings,
    f.fresher_role_count,
    f.experienced_count,
    f.internship_count,
    f.hackathon_count,
    f.layoff_count
  from filtered f
  order by
    f.country_rank asc,
    (f.fresher_role_count + f.experienced_count + f.internship_count) desc,
    f.name asc
  limit greatest(50, least(coalesce(max_results, 1000), 1000))
  offset greatest(0, coalesce(p_offset, 0));
$$;

grant execute on function public.get_companies_in_bounds(
  double precision, double precision, double precision, double precision,
  text, boolean, boolean, boolean, boolean, text, integer, integer
) to anon, authenticated;

-- 4. One-time cleanup of legacy leaked internal source names & unconditional 'Live Verified'
--    (Only touches text labels — does NOT delete any company or job rows.)
update public.companies
set
  tagline = 'Active openings in ' || coalesce(nullif(city, ''), 'India') || ' across ' || coalesce(nullif(industry, ''), 'Technology & Services') || '.',
  updated_at = now()
where tagline ilike '%linkedin_guest%'
   or tagline ilike '%aggregated via%'
   or tagline ilike '%live verified openings%';

update public.companies
set
  headcount_india = 'Employer',
  updated_at = now()
where headcount_india = 'Live Verified';

update public.job_intakes
set batch_or_duration = 'Experienced'
where batch_or_duration ilike '%linkedin_guest%'
   or batch_or_duration ilike 'Live (%';

update public.job_intakes
set skills = array(
  select s
  from unnest(skills) as s
  where lower(s) not in (
    'linkedin_guest', 'adzuna', 'jooble', 'jsearch', 'workday', 'ats',
    'oracle_hcm', 'eightfold', 'amazon', 'remote_boards',
    'hitec city', 'gachibowli', 'financial district', 'madhapur',
    'kondapur', 'balanagar ida', 'begumpet', 'banjara hills', 'uppal',
    'genome valley', 'hyderabad', 'bengaluru', 'pune', 'chennai', 'mumbai', 'ncr'
  )
)
where skills is not null
  and exists (
    select 1
    from unnest(skills) as s
    where lower(s) in (
      'linkedin_guest', 'adzuna', 'jooble', 'jsearch', 'workday', 'ats',
      'oracle_hcm', 'eightfold', 'amazon', 'remote_boards',
      'hitec city', 'gachibowli', 'financial district', 'madhapur',
      'kondapur', 'balanagar ida', 'begumpet', 'banjara hills', 'uppal',
      'genome valley', 'hyderabad', 'bengaluru', 'pune', 'chennai', 'mumbai', 'ncr'
    )
  );

commit;
