-- Point origin_gateway_fares at the normalized cached_fares table.
-- Identical result semantics to the matview-backed version: inner-join airports on origin
-- (filters origins not in airports), left-join airports for destination city, cheapest per gateway.
create or replace function public.origin_gateway_fares(
  p_tier text, p_value text, p_date_start date default null, p_date_end date default null)
 returns table(gateway_iata text, city text, origin_iata text,
   leg1_price numeric, leg1_stops integer, leg1_duration integer, leg1_depart date)
 language sql stable security definer set search_path to 'public'
as $function$
  select distinct on (f.destination_iata)
    f.destination_iata, dest.city, f.origin_iata,
    f.price, f.stops, f.duration_minutes, f.depart_date
  from public.cached_fares f
  join public.airports orig on orig.iata_code = f.origin_iata
    and ((p_tier='region'  and (orig.region = p_value or orig.region_code = p_value))
      or (p_tier='country' and orig.country = p_value)
      or (p_tier='city'    and orig.metro_code = p_value)
      or (p_tier='airport' and orig.iata_code = p_value))
  left join public.airports dest on dest.iata_code = f.destination_iata
  where f.updated_at > now() - interval '21 days'
    and (p_date_start is null or f.depart_date >= p_date_start)
    and (p_date_end   is null or f.depart_date <= p_date_end)
  order by f.destination_iata, f.price asc;
$function$;
