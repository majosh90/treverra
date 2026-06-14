-- Accounts Phase B — onboarding marker
-- PRD: Mission-Control/treverra/PRD-user-accounts.md (Phase B)
alter table public.profiles add column if not exists onboarded_at timestamptz;
comment on column public.profiles.onboarded_at is
  'Set when the user completes onboarding (home airport + interests + first follow). NULL = not yet onboarded.';
