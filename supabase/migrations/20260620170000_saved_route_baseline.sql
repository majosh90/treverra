-- E2 new-route detection: per-saved-item set of gateways already seen serving it.
-- A gateway present now but absent here = a "new way in". Also holds optional typical_price (E-typical).
create table if not exists public.saved_route_baseline (
  saved_row_table text not null,
  saved_row_id    uuid not null,
  seen_gateways   jsonb not null default '[]'::jsonb,
  typical_price   integer,
  updated_at      timestamptz not null default now(),
  primary key (saved_row_table, saved_row_id)
);
alter table public.saved_route_baseline enable row level security;
