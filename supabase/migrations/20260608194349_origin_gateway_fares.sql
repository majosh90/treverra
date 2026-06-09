-- Build 3.2 / Stage 1 (rev. for Stage 2, date-aware): leg-1 RPC for the origin-first pivot.
-- Generalizes homepage_min_prices() — takes an origin filter (tier + value) and an optional
-- departure-date window, and returns, per gateway (cached destination), the CHEAPEST leg-1
-- fare in that window from that origin, plus the originating airport, stops, duration, and the
-- fare's depart date (the EF needs the date to compute leg-2 = arrival + stay). leg-2 (gateway
-- → final destination) is priced downstream by the search-gateways EF for arrival + stay.
--
-- Safety pattern as homepage_min_prices: SECURITY DEFINER, cheapest row only, item-level origin
-- filter (region_filter labels NOT trusted), one-way + <21d, price + date regex guards. Tiers
-- mirror search-flights `origin_filter`: region -> orig.region OR orig.region_code; country ->
-- orig.country; city -> orig.metro_code; airport -> orig.iata_code. Null dates = any date.
-- Reversible: DROP FUNCTION public.origin_gateway_fares(text, text, date, date);

drop function if exists public.origin_gateway_fares(text, text);
drop function if exists public.origin_gateway_fares(text, text, date, date);

create function public.origin_gateway_fares(
  p_tier text,
  p_value text,
  p_date_start date default null,
  p_date_end date default null
)
returns table (
  gateway_iata text,
  city text,
  origin_iata text,
  leg1_price numeric,
  leg1_stops int,
  leg1_duration int,
  leg1_depart date
)
language sql
stable
security definer
set search_path = public
as $$
  select distinct on (sc.destination_iata)
    sc.destination_iata as gateway_iata,
    a.city,
    r->>'origin_iata' as origin_iata,
    (r->>'price')::numeric as leg1_price,
    nullif(r->>'stops', '')::int as leg1_stops,
    nullif(r->>'duration_minutes', '')::int as leg1_duration,
    (r->>'depart_date')::date as leg1_depart
  from search_cache sc
  cross join lateral jsonb_array_elements(sc.results) r
  join airports orig
    on orig.iata_code = r->>'origin_iata'
   and (
        (p_tier = 'region'  and (orig.region = p_value or orig.region_code = p_value))
     or (p_tier = 'country' and orig.country = p_value)
     or (p_tier = 'city'    and orig.metro_code = p_value)
     or (p_tier = 'airport' and orig.iata_code = p_value)
   )
  left join airports a
    on a.iata_code = sc.destination_iata
  where sc.trip_type = 'one_way'
    and sc.updated_at > now() - interval '21 days'
    and (r->>'price') ~ '^[0-9]+(\.[0-9]+)?$'
    and (r->>'depart_date') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    and (p_date_start is null or (r->>'depart_date')::date >= p_date_start)
    and (p_date_end   is null or (r->>'depart_date')::date <= p_date_end)
  order by sc.destination_iata, (r->>'price')::numeric asc;
$$;

revoke all on function public.origin_gateway_fares(text, text, date, date) from public;
grant execute on function public.origin_gateway_fares(text, text, date, date) to anon, authenticated;
