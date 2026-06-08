-- Homepage "From the trove" price line (PRD-homepage-expansion.md §6).
-- Applied to treverra-dev 2026-06-07 via Supabase MCP (migration name:
-- homepage_min_prices_function); kept here so the repo carries the schema.
--
-- search_cache has RLS with no policies (anon cannot read it); this SECURITY
-- DEFINER function exposes ONLY aggregated minimum prices, never raw rows.
-- Honest-pricing guards:
--   * item-level origin filter against airports.region = 'north_america'
--     (legacy cache rows mislabel region_filter; row labels are not trusted)
--   * one-way trips only, rows fresher than 21 days only
create or replace function public.homepage_min_prices()
returns table (destination_iata text, city text, min_price numeric)
language sql
stable
security definer
set search_path = public
as $$
  select
    sc.destination_iata,
    a.city,
    min((r->>'price')::numeric) as min_price
  from search_cache sc
  cross join lateral jsonb_array_elements(sc.results) r
  join airports orig
    on orig.iata_code = r->>'origin_iata'
   and orig.region = 'north_america'
  left join airports a
    on a.iata_code = sc.destination_iata
  where sc.trip_type = 'one_way'
    and sc.updated_at > now() - interval '21 days'
    and (r->>'price') ~ '^[0-9]+(\.[0-9]+)?$'
  group by sc.destination_iata, a.city;
$$;

revoke all on function public.homepage_min_prices() from public;
grant execute on function public.homepage_min_prices() to anon, authenticated;