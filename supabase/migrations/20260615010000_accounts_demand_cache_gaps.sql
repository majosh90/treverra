-- Demand-driven cache warming: rank demanded destinations vs fresh cache coverage.
-- Admin-only (is_admin guard), PII-free; uncovered high-demand rows are enrichment targets.
create or replace function public.demand_cache_gaps()
returns table(destination_iata text, demand bigint, cached_fresh boolean, last_cached timestamptz)
language plpgsql security definer set search_path = public stable as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return query
    with demand as (
      select se.destination_iata, count(*)::bigint as n
        from public.search_events se where se.destination_iata is not null group by se.destination_iata
      union all
      select ss.destination_iata, count(*)::bigint
        from public.saved_searches ss where ss.destination_iata is not null group by ss.destination_iata
      union all
      select ss.gateway_iata, count(*)::bigint
        from public.saved_searches ss where ss.gateway_iata is not null group by ss.gateway_iata
      union all
      select sd.destination_iata, count(*)::bigint
        from public.saved_destinations sd group by sd.destination_iata
    ),
    agg as (select d.destination_iata, sum(d.n)::bigint as demand from demand d group by d.destination_iata),
    cache as (
      select sc.destination_iata, max(sc.updated_at) as last_cached,
             bool_or(sc.updated_at >= now() - interval '21 days') as fresh
        from public.search_cache sc group by sc.destination_iata
    )
    select a.destination_iata, a.demand, coalesce(c.fresh, false) as cached_fresh, c.last_cached
      from agg a left join cache c on c.destination_iata = a.destination_iata
     order by coalesce(c.fresh, false) asc, a.demand desc;
end; $$;
revoke execute on function public.demand_cache_gaps() from public;
grant execute on function public.demand_cache_gaps() to authenticated;
