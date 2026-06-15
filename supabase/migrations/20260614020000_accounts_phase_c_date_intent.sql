-- Accounts Phase C — date intent + price thresholds on saved items
-- Capture the user's date INTENT (range / flexible / months / any) instead of a derived narrow window,
-- make it editable, and allow a per-item price threshold for alerts.
alter table public.saved_searches add column if not exists date_mode text;
alter table public.saved_searches add column if not exists target_date date;
alter table public.saved_searches add column if not exists flex_days smallint;
alter table public.saved_searches add column if not exists months smallint[] not null default '{}';
alter table public.saved_searches add column if not exists price_threshold integer;
alter table public.saved_destinations add column if not exists price_threshold integer;
