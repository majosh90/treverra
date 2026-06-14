-- Accounts Phase B — onboarding marker
-- PRD: Mission-Control/treverra/PRD-user-accounts.md (Phase B)
alter table public.profiles add column if not exists onboarded_at timestamptz;
comment on column public.profiles.onboarded_at is
  'Set when the user completes onboarding (home airport + interests + first follow). NULL = not yet onboarded.';

-- Backfill profiles + default email prefs for users created before the handle_new_user trigger.
insert into public.profiles (id, email)
select u.id, u.email from auth.users u
on conflict (id) do nothing;

insert into public.user_email_preferences (user_id, flow, enabled, frequency)
select u.id, 'weekly_digest', true, 'weekly' from auth.users u
on conflict (user_id, flow) do nothing;

insert into public.user_email_preferences (user_id, flow, enabled, frequency)
select u.id, 'newsletter', false, null from auth.users u
on conflict (user_id, flow) do nothing;
