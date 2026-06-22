-- Treverra security hardening — safe subset
-- Applied to treverra-dev (cxqcdjbuxetwecztmkxe) 2026-06-22 via Supabase MCP.
-- Idempotent: safe to re-run and safe to commit to supabase/migrations as source of truth.
--
-- Context: the public Treverra site is ANONYMOUS by design. Flight search and the
-- homepage read fares through SECURITY DEFINER RPCs (origin_gateway_fares,
-- homepage_min_prices) that run as owner and BYPASS RLS. Enabling RLS on the base
-- table therefore does NOT affect the live site. Verified post-apply:
--   - homepage_min_prices() as anon still returns rows
--   - direct SELECT on cached_fares as anon now -> permission denied
--
-- Rollback (if ever needed): alter table public.cached_fares disable row level security;

-- 1. cached_fares: enable RLS. Clears advisor 0013 (rls_disabled_in_public, ERROR).
--    No policy is added on purpose -> no direct anon/authenticated table access.
alter table public.cached_fares enable row level security;

-- 2. Remove over-broad direct grants from the public roles. anon/authenticated must
--    never touch the fares table directly — only via the SECURITY DEFINER RPCs.
revoke select, insert, update, delete, truncate, references, trigger
  on public.cached_fares from anon, authenticated;

-- 3. Internal/maintenance functions should not be callable by anonymous visitors.
revoke execute on function public.cached_fares_sync() from anon, authenticated;
revoke execute on function public.demand_cache_gaps() from anon;

-- 4. cached_fares_sync is a trigger function and must not be REST-callable at all.
--    Remove the PUBLIC execute grant entirely (clears advisor 0028 + 0029).
--    postgres/service_role retained for the trigger + backend. Verified ACL after:
--    cached_fares_sync = postgres=X | service_role=X
revoke execute on function public.cached_fares_sync() from public;

-- NOTE (intentionally NOT changed): demand_* functions remain executable by the
-- `authenticated` role because the Treverra admin UI calls them from the browser.
-- This is SAFE and already correct: every demand_* function body begins with
--   `if not public.is_admin() then raise exception 'admin only'; end if;`
-- so a non-admin signed-in user calling the RPC directly is rejected (verified
-- 2026-06-22: SET ROLE authenticated -> demand_searched_destinations() raises
-- 'admin only'). The 0029 advisor warnings on these are benign — the grant is
-- backstopped by an in-function is_admin() check, which is the recommended pattern.
