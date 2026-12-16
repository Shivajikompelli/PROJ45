-- ============================================================================
-- HireRadar — Phase 2 Track #2: Crowd-Powered Global Auto-Caching RPC
-- Allows any client search for a worldwide company (Wikidata / OSM) to safely
-- cache that company permanently into `public.companies` without exposing the
-- Supabase service_role key.
-- ============================================================================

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
  -- Strict guardrails: only allow global-* IDs, valid coordinates, and non-empty names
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
