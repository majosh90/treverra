-- World cities reference (population >= 15k) for wishlist suggestions incl. satellites.
-- Data loaded separately from cities_import.csv via the Supabase Table Editor CSV import.
create extension if not exists pg_trgm;
create table if not exists public.cities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  country text not null,
  country_code text,
  population integer,
  lat double precision,
  lon double precision
);
alter table public.cities enable row level security;
drop policy if exists cities_public_read on public.cities;
create policy cities_public_read on public.cities for select to anon, authenticated using (true);
create index if not exists cities_name_trgm on public.cities using gin (name gin_trgm_ops);
create index if not exists cities_population_idx on public.cities (population desc);
