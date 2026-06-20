-- Daily price-alerts scan at 13:00 UTC (E1 price drops + E2 new routes). The engine
-- reprices armed items, fires on drops/new-routes, batches per user, dedupes.
-- PREREQUISITE (out-of-band, not committed): Vault secret 'digest_cron_secret' (shared with digest).
select cron.schedule(
  'price-alerts-daily',
  '0 13 * * *',
  $cmd$
  select net.http_post(
    url := 'https://cxqcdjbuxetwecztmkxe.supabase.co/functions/v1/price-route-alerts',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN4cWNkamJ1eGV0d2VjenRta3hlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYyODQzOTAsImV4cCI6MjA5MTg2MDM5MH0.pPW_ceWTgcDS5CxvAMMexGBGjMfZGME4ujOfTkJDgJs',
      'x-digest-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'digest_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $cmd$
);
