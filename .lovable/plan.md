# Add BUR, LGB, DAL to airports + establish /tooling-docs/

Scoped data + docs change. No code surfaces touched.

## 1. Insert three rows into `airports` (treverra-dev)

Name convention check against the 19 existing NA Tier-1 rows: full official names, "Airport" suffix when part of the official name (e.g. "LaGuardia Airport", "John Wayne Airport-Orange County"), no IATA prefix. User-suggested names fit cleanly.

| iata | name | city | country | region | lat | lon | timezone |
|------|------|------|---------|--------|-----|-----|----------|
| BUR | Hollywood Burbank Airport | Burbank | United States | north_america | 34.2007 | -118.3587 | America/Los_Angeles |
| LGB | Long Beach Airport | Long Beach | United States | north_america | 33.8177 | -118.1516 | America/Los_Angeles |
| DAL | Dallas Love Field | Dallas | United States | north_america | 32.8471 | -96.8518 | America/Chicago |

Executed via `supabase--migration` (a single INSERT statement — schema is unchanged). After insert, re-run the audit query on these three IATAs to confirm presence + correct region/country.

## 2. Create `/tooling-docs/` at repo root

### `/tooling-docs/README.md`
Explains:
- Purpose: per-table reference docs for every Supabase table in Treverra
- Regeneration rule: any schema change (CREATE/ALTER/migration) requires updating that table's handoff doc before PR completes
- Eight-element structure each doc follows:
  1. Table name + purpose
  2. Columns (name / type / nullable / default)
  3. RLS policies
  4. Indexes (including partial)
  5. Foreign key relationships (both directions)
  6. One literal JSON sample row
  7. Consumer notes (code paths + external systems incl. Cowork skills)
  8. Changelog
- Why it exists: keeps Cowork (Claude Desktop + Kiwi MCP) and Lovable in sync; prevents Cowork from building against stale assumptions

### `/tooling-docs/airports_handoff.md`
All eight sections populated:
- Purpose: canonical airport reference (433 rows after this change), public-read, referenced by post_destinations and consumed by search_cache patterns
- Columns: iata_code, name, city, country, region, latitude, longitude, timezone (all NOT NULL, no defaults)
- RLS: public SELECT (`Airports are publicly readable`, USING true); no INSERT/UPDATE/DELETE policies — writes are service-role only
- Indexes: PK on iata_code (note: confirm during write)
- FKs: none outbound. Inbound: `post_destinations.iata_code → airports.iata_code` (CASCADE). search_cache references airports by IATA string without an FK.
- Sample row: JFK (literal JSON pulled from existing data)
- Consumers:
  - Read: `DestinationAutocomplete` (search), `search-flights` Edge Function (origin/destination enrichment), `post_destinations` FK target, `MultiDestinationSelect` (admin editor)
  - External: Cowork Kiwi enrichment skill verifies NA origin IATA presence before writing to `search_cache`
- Changelog: `2026-05-20 — Added BUR, LGB, DAL to support Cowork's Kiwi enrichment for LA-basin and Dallas-Love-Field origins. NA Tier-1 IATA list now complete (22/22). First handoff doc created under new /tooling-docs/ convention.`

## Out of scope
No other airports, no schema changes (city_code is Phase 2), no edits to existing 433 rows, no code changes, no other table docs.

## Execution order
1. `supabase--migration` with INSERT for the 3 rows → user approves
2. Verify via read query
3. Write `/tooling-docs/README.md` and `/tooling-docs/airports_handoff.md`
