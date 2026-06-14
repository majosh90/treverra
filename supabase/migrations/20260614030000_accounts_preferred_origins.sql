-- Accounts — up to 3 preferred origin cities per user (first = primary).
create table if not exists public.user_preferred_origins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  city text not null,
  country text not null,
  metro_code text,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, city, country)
);
alter table public.user_preferred_origins enable row level security;
drop policy if exists upo_all_own on public.user_preferred_origins;
create policy upo_all_own on public.user_preferred_origins
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

insert into public.user_preferred_origins (user_id, city, country, metro_code, sort_order)
select id, home_city, coalesce(home_country, ''), home_metro_code, 0
from public.profiles where home_city is not null
on conflict (user_id, city, country) do nothing;
