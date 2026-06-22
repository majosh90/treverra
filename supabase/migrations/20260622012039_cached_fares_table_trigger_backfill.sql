-- Durable fix: normalized one-way fares table, trigger-synced from search_cache.
-- PRD-cached-fares-normalized.md (D1 trigger, D2 origin_iata-only, D3 one_way-only).
create table if not exists public.cached_fares (
  cache_id         uuid not null references public.search_cache(id) on delete cascade,
  destination_iata text not null,
  origin_iata      text not null,
  depart_date      date not null,
  price            numeric not null,
  stops            int,
  duration_minutes int,
  updated_at       timestamptz not null
);

create index if not exists idx_cf_origin     on public.cached_fares (origin_iata);
create index if not exists idx_cf_dest_price on public.cached_fares (destination_iata, price);
create index if not exists idx_cf_updated    on public.cached_fares (updated_at);
create index if not exists idx_cf_cache_id   on public.cached_fares (cache_id);

-- Re-explode only the changed row; one_way only (round_trip => delete-then-no-insert).
create or replace function public.cached_fares_sync() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  delete from public.cached_fares where cache_id = NEW.id;
  if NEW.trip_type = 'one_way' then
    insert into public.cached_fares
      (cache_id, destination_iata, origin_iata, depart_date, price, stops, duration_minutes, updated_at)
    select NEW.id, NEW.destination_iata, r->>'origin_iata',
      (r->>'depart_date')::date, (r->>'price')::numeric,
      nullif(r->>'stops','')::int, nullif(r->>'duration_minutes','')::int, NEW.updated_at
    from jsonb_array_elements(NEW.results) r
    where (r->>'price') ~ '^[0-9]+(\.[0-9]+)?$'
      and (r->>'depart_date') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      and (r->>'origin_iata') is not null;
  end if;
  return NEW;
end;
$$;

drop trigger if exists trg_cached_fares_sync on public.search_cache;
create trigger trg_cached_fares_sync
  after insert or update on public.search_cache
  for each row execute function public.cached_fares_sync();

-- One-time backfill of existing one_way rows.
insert into public.cached_fares
  (cache_id, destination_iata, origin_iata, depart_date, price, stops, duration_minutes, updated_at)
select sc.id, sc.destination_iata, r->>'origin_iata',
  (r->>'depart_date')::date, (r->>'price')::numeric,
  nullif(r->>'stops','')::int, nullif(r->>'duration_minutes','')::int, sc.updated_at
from public.search_cache sc
cross join lateral jsonb_array_elements(sc.results) r
where sc.trip_type='one_way'
  and (r->>'price') ~ '^[0-9]+(\.[0-9]+)?$'
  and (r->>'depart_date') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  and (r->>'origin_iata') is not null;

analyze public.cached_fares;
