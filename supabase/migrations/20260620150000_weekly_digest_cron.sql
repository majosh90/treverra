-- Weekly digest scheduler (D1). Enables pg_cron + pg_net and schedules the
-- weekly-digest edge function hourly on Sun & Mon (UTC). The function self-filters
-- to each user's Sunday 18:00 local time and dedupes via sent_notifications, so
-- each user receives at most one digest per week.
--
-- PREREQUISITE (provisioned out-of-band; NOT committed): a Supabase Vault secret
-- named 'digest_cron_secret' holding the x-digest-secret value the edge function
-- validates. Provision once per environment:
--   select vault.create_secret('<DIGEST_CRON_SECRET>', 'digest_cron_secret', 'weekly-digest invocation');
-- The apikey below is the public anon/publishable key (safe to commit).

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'weekly-digest-hourly',
  '0 * * * 0,1',
  $cmd$
  select net.http_post(
    url := 'https://cxqcdjbuxetwecztmkxe.supabase.co/functions/v1/weekly-digest',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN4cWNkamJ1eGV0d2VjenRta3hlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYyODQzOTAsImV4cCI6MjA5MTg2MDM5MH0.pPW_ceWTgcDS5CxvAMMexGBGjMfZGME4ujOfTkJDgJs',
      'x-digest-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'digest_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $cmd$
);
