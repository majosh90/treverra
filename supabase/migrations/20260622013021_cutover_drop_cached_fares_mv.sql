-- Cutover: removed the interim materialized view + its refresh cron after cached_fares verified live.
-- Applied to treverra-dev 2026-06-21. Idempotent.
select cron.unschedule('refresh_cached_fares_mv')
  where exists (select 1 from cron.job where jobname = 'refresh_cached_fares_mv');

drop materialized view if exists public.cached_fares_mv;
