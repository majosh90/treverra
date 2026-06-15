-- Accounts Phase C — saved routes (gateway-level)
-- PRD: Mission-Control/treverra/PRD-user-accounts.md (Phase C: save searches/gateways/routes)
-- A saved_searches row with gateway_iata set = a saved two-leg route; null = a plain query.
-- (saved_destinations is reused to store saved GATEWAYS; search_events/saved_searches existed from Phase A.)
alter table public.saved_searches add column if not exists gateway_iata text references public.airports(iata_code);
