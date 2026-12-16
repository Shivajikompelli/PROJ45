-- ============================================================================
-- HireRadar — Phase 2 Track #3: Zoom-Aware Spatial Density & Priority Ordering
-- Ensures actively hiring companies ALWAYS appear first at country/world zoom,
-- while smoothly revealing all directory companies as you zoom into a city.
-- ============================================================================

drop function if exists public.get_companies_in_bounds(
  double precision, double precision, double precision, double precision,
  text, boolean, boolean, boolean, boolean, text
);

drop function if exists public.get_companies_in_bounds(
  double precision, double precision, double precision, double precision,
  text, boolean, boolean, boolean, boolean, text, integer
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
  max_results integer default 600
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
  limit greatest(50, least(coalesce(max_results, 1000), 1500));
$$;

grant execute on function public.get_companies_in_bounds(
  double precision, double precision, double precision, double precision,
  text, boolean, boolean, boolean, boolean, text, integer
) to anon, authenticated;
