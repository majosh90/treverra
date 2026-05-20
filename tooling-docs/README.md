# /tooling-docs/

Canonical, per-table reference docs for every Supabase table in Treverra. The source of truth for what each table looks like, who reads and writes it, and how it has changed.

## Why this folder exists

Treverra's backend is co-maintained by two systems:

- **Lovable-side** (this codebase): the React app and Supabase Edge Functions.
- **Cowork-side** (Claude Desktop + Kiwi MCP): enrichment skills that write into shared tables like `search_cache`.

Without a shared reference, Cowork ends up building against stale schema assumptions. These handoff docs are the contract.

## The regeneration rule

Any schema change to a Supabase table — `CREATE TABLE`, `ALTER TABLE`, or any migration file touching that table — requires regenerating or updating that table's handoff doc **before the PR completes**. The doc lives alongside the migration in the same change.

Data-only inserts/updates do not require a doc regeneration, but they should be noted in the table's changelog section if they change the table's effective shape (e.g. completing a reference set like "all NA Tier-1 IATAs present").

## Eight-element doc structure

Every `{table}_handoff.md` follows the same eight sections, in this order:

1. **Name + purpose** — what the table is, what it represents in the product
2. **Columns** — name, type, nullable, default (skip standard fields if irrelevant)
3. **RLS policies** — every policy, with command, role, and expression
4. **Indexes** — every index including partial indexes, with definition
5. **Foreign keys** — both outbound (FROM this table) and inbound (TO this table)
6. **Sample row** — one literal JSON object from real data, representative
7. **Consumer notes** — code paths that read/write (file paths) and external systems (Cowork skills, third-party APIs)
8. **Changelog** — dated entries, newest first, one line per material change

## Folder layout

`/tooling-docs/` holds two kinds of artifacts:

- **Per-table reference docs at the root level** (e.g. `airports_handoff.md`) — evergreen reference material describing the current shape of a Supabase table. Kept in sync via the schema-doc regeneration rule above.
- **Project-coordination handoff docs under `coordination-handoffs/`** — versioned contracts between tools (Lovable, Cowork, others), captured at points in time. See `coordination-handoffs/README.md` for the sub-folder convention (versioning, lifecycle, why it exists).

## Current docs

- `airports_handoff.md` — airport reference table (433 rows)
- `search_cache_handoff.md` — search result cache, 11 columns, written by Edge Function (Travelpayouts + SerpApi) and Cowork (Kiwi enrichment), service-role only

To be created as their respective work touches them: `posts`, `post_destinations`, `subscribers`, `admin_emails`.
