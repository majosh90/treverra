-- Interim: point origin_gateway_fares at the materialized view (superseded by migration 4).
create or replace function public.origin_gateway_fares(
  p_tier text, p_value text, p_date_start date default null, p_date_end date default null)
 returns table(gateway_iata text, city text, origin_iata text,
   leg1_price numeric, leg1_stops integer, leg1_duration integer, leg1_depart date)
 language sql stable security definer set search_path to 'public'
as $function$
  select distinct on (f.destination_iata)
    f.destination_iata, f.destination_city, f.origin_iata,
    f.price, f.stops, f.duration_minutes, f.depart_date
  from cached_fares_mv f
  where f.updated_at > now() - interval '21 days'
    and ((p_tier='region'  and (f.origin_region = p_value or f.origin_region_code = p_value))
      or (p_tier='country' and f.origin_country = p_value)
      or (p_tier='city'    and f.origin_metro_code = p_value)
      or (p_tier='airport' and f.origin_iata = p_value))
    and (p_date_start is null or f.depart_date >= p_date_start)
    and (p_date_end   is null or f.depart_date <= p_date_end)
  order by f.destination_iata, f.price asc;
$function$;
