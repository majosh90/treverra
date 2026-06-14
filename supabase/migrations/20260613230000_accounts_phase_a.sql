-- Accounts Phase A — auth + profile + interest graph + capture tables
-- PRD: Mission-Control/treverra/PRD-user-accounts.md (handoff 3.4 + 3.5)
-- Idempotent: safe to re-apply.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  home_airport_iata text references public.airports(iata_code),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create table if not exists public.user_travel_interests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  interest text not null,
  created_at timestamptz not null default now(),
  unique (user_id, interest)
);
alter table public.user_travel_interests enable row level security;

create table if not exists public.user_destination_interests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  scope text not null check (scope in ('country','metro','iata')),
  value text not null,
  months smallint[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (user_id, scope, value)
);
alter table public.user_destination_interests enable row level security;

create table if not exists public.saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text,
  origin_tier text check (origin_tier in ('region','country','city','airport')),
  origin_value text,
  destination_iata text references public.airports(iata_code),
  date_start date,
  date_end date,
  trip_type text check (trip_type in ('one_way','round_trip')),
  stay_nights smallint,
  alert_enabled boolean not null default false,
  last_seen_price integer,
  created_at timestamptz not null default now()
);
alter table public.saved_searches enable row level security;

create table if not exists public.saved_destinations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  destination_iata text not null references public.airports(iata_code),
  alert_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, destination_iata)
);
alter table public.saved_destinations enable row level security;

create table if not exists public.user_email_preferences (
  user_id uuid not null references auth.users(id) on delete cascade,
  flow text not null,
  enabled boolean not null default true,
  frequency text check (frequency in ('instant','daily','weekly')),
  updated_at timestamptz not null default now(),
  primary key (user_id, flow)
);
alter table public.user_email_preferences enable row level security;

create table if not exists public.sent_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  flow text not null,
  ref text not null,
  sent_at timestamptz not null default now(),
  unique (user_id, flow, ref)
);
alter table public.sent_notifications enable row level security;

create table if not exists public.search_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  origin_tier text,
  origin_value text,
  destination_iata text,
  date_start date,
  date_end date,
  created_at timestamptz not null default now()
);
alter table public.search_events enable row level security;

create table if not exists public.cta_clicks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  gateway_iata text,
  route text,
  post_id uuid references public.posts(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.cta_clicks enable row level security;

-- functions & triggers
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end;
$$;

drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_email_prefs_updated on public.user_email_preferences;
create trigger trg_email_prefs_updated before update on public.user_email_preferences
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;

  insert into public.user_email_preferences (user_id, flow, enabled, frequency)
  values (new.id, 'weekly_digest', true, 'weekly'),
         (new.id, 'newsletter', false, null)
  on conflict (user_id, flow) do nothing;

  return new;
end;
$$;
revoke execute on function public.handle_new_user() from anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- RLS policies
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles for select to authenticated using (auth.uid() = id);
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles for insert to authenticated with check (auth.uid() = id);
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists uti_all_own on public.user_travel_interests;
create policy uti_all_own on public.user_travel_interests for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists udi_all_own on public.user_destination_interests;
create policy udi_all_own on public.user_destination_interests for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists ss_all_own on public.saved_searches;
create policy ss_all_own on public.saved_searches for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists sd_all_own on public.saved_destinations;
create policy sd_all_own on public.saved_destinations for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists uep_all_own on public.user_email_preferences;
create policy uep_all_own on public.user_email_preferences for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists sn_select_own on public.sent_notifications;
create policy sn_select_own on public.sent_notifications for select to authenticated using (auth.uid() = user_id);

-- behavioral capture: anyone may insert (anon + auth), no select (admin-read deferred to Phase F)
drop policy if exists se_insert_any on public.search_events;
create policy se_insert_any on public.search_events for insert to anon, authenticated with check (true);
drop policy if exists cc_insert_any on public.cta_clicks;
create policy cc_insert_any on public.cta_clicks for insert to anon, authenticated with check (true);
