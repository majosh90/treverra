-- Saved gateways need a price anchor for drop detection (parity with saved_searches).
alter table public.saved_destinations add column if not exists last_seen_price integer;
