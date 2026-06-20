-- price_alert opt-in: add to signup trigger + seed existing users; coverage tracking for found-fares.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;

  insert into public.user_email_preferences (user_id, flow, enabled, frequency)
  values (new.id, 'weekly_digest', true, 'weekly'),
         (new.id, 'price_alert', true, null),
         (new.id, 'newsletter', false, null)
  on conflict (user_id, flow) do nothing;

  return new;
end;
$$;

insert into public.user_email_preferences (user_id, flow, enabled, frequency)
select id, 'price_alert', true, null from public.profiles
on conflict (user_id, flow) do nothing;

alter table public.saved_searches add column if not exists last_covered boolean;
alter table public.saved_destinations add column if not exists last_covered boolean;
