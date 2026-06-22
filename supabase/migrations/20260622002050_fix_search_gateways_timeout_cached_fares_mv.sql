-- Interim fix (P1): pre-explode search_cache one-way fares into an indexed materialized view.
-- Restores search-gateways from ~8s timeout (500s) to ~100ms. Superseded by cached_fares (migrations 3-5).
create materialized view if not exists cached_fares_mv as
select
  sc.destination_iata,
  dest.city                              as destination_city,
  sc.updated_at,
  (r->>'origin_iata')                    as origin_iata,
  orig.region                            as origin_region,
  orig.region_code                       as origin_region_code,
  orig.country                           as origin_country,
  orig.metro_code                        as origin_metro_code,
  (r->>'price')::numeric                 as price,
  nullif(r->>'stops','')::int            as stops,
  nullif(r->>'duration_minutes','')::int as duration_minutes,
  (r->>'depart_date')::date              as depart_date
from search_cache sc
cross join lateral jsonb_array_elements(sc.results) r
join airports orig on orig.iata_code = r->>'origin_iata'
left join airports dest on dest.iata_code = sc.destination_iata
where sc.trip_type = 'one_way'
  and (r->>'price') ~ '^[0-9]+(\.[0-9]+)?$'
  and (r->>'depart_date') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';

create index if not exists idx_cfmv_region      on cached_fares_mv (origin_region);
create index if not exists idx_cfmv_region_code on cached_fares_mv (origin_region_code);
create index if not exists idx_cfmv_country     on cached_fares_mv (origin_country);
create index if not exists idx_cfmv_metro       on cached_fares_mv (origin_metro_code);
create index if not exists idx_cfmv_origin      on cached_fares_mv (origin_iata);
create index if not exists idx_cfmv_dest_price  on cached_fares_mv (destination_iata, price);
create index if not exists idx_cfmv_updated     on cached_fares_mv (updated_at);

analyze cached_fares_mv;

-- 10-min refresh job (created on dev outside migration history; included here for reproducibility).
-- Requires pg_cron. Unscheduled by the cutover migration.
-- select cron.schedule('refresh_cached_fares_mv', '*/10 * * * *', 'refresh materialized view cached_fares_mv;');
