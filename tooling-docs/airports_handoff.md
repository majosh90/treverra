# airports

## 1. Purpose

Canonical reference of every airport Treverra knows about. Provides IATA → city/country/region/coordinates/timezone lookup for the search product (origin and destination enrichment), the admin content editor (destination tagging), and Cowork-side enrichment skills (NA-origin gating before writing Kiwi rows to `search_cache`). Public-read, service-role-only writes. 433 rows as of 2026-05-20.

## 2. Columns

| Column | Type | Nullable | Default |
|--------|------|----------|---------|
| iata_code | text | NO | — |
| name | text | NO | — |
| city | text | NO | — |
| country | text | NO | — |
| region | text | NO | — |
| latitude | double precision | NO | — |
| longitude | double precision | NO | — |
| timezone | text | NO | — |

No `created_at` / `updated_at`. No `city_code` (reserved for Phase 2 of the search-form redesign; not yet added).

## 3. RLS policies

RLS is enabled. Single policy:

- **Airports are publicly readable** — `SELECT`, role `public`, `USING (true)`

No `INSERT` / `UPDATE` / `DELETE` policies exist. All writes go through the service role (migrations + ad-hoc inserts via the Supabase tooling). Anon and authenticated clients cannot modify the table.

## 4. Indexes

| Index | Definition |
|-------|------------|
| `airports_pkey` | `UNIQUE btree (iata_code)` — primary key |
| `airports_city_idx` | `btree (city)` |
| `airports_country_idx` | `btree (country)` |
| `airports_region_idx` | `btree (region)` |

No partial indexes. No GIN/GIST indexes. Coordinates are not spatially indexed (Treverra does not run radius queries against airports at the DB layer).

## 5. Foreign keys

**Outbound (FROM airports):** none. `airports` is a top-level reference table.

**Inbound (TO airports.iata_code):**

- `post_destinations.iata_code → airports.iata_code` (`ON DELETE CASCADE`). Composite PK `(post_id, iata_code)`. Deleting an airport row would cascade-delete every post-destination tag pointing at it.

**Soft references (no FK constraint):**

- `search_cache.destination_iata` is a `text` column holding IATA codes but is not constrained to `airports`. The search-flights Edge Function and Cowork-side Kiwi enrichment treat unknown IATAs as silent drops via region filtering.

## 6. Sample row

```json
{
  "iata_code": "JFK",
  "name": "John F Kennedy International Airport",
  "city": "New York",
  "country": "United States",
  "region": "north_america",
  "latitude": 40.6398,
  "longitude": -73.7789,
  "timezone": "America/New_York"
}
```

## 7. Consumer notes

**Lovable-side reads:**

- `src/components/DestinationAutocomplete.tsx` — destination typeahead for the search form (queries by `city`, `name`, `iata_code`).
- `src/components/admin/post-edit/MultiDestinationSelect.tsx` — wraps `DestinationAutocomplete` in single-mode for tagging posts to destinations.
- `src/hooks/useAirportCity.ts` — IATA → city resolver used in result cards and FlightCTA injection.
- `src/components/MapView.tsx` and `src/components/map/*` — pulls lat/lon for origin/destination markers on the results map.
- `supabase/functions/search-flights/index.ts` — enriches Travelpayouts, SerpApi, and Kiwi result rows with `city`/`name`/`region`/coordinates from this table; also uses `region` for the NA-origin gate.
- `supabase/functions/sitemap/index.ts` — joins `post_destinations` for canonical post URLs by destination.

**Lovable-side writes:** none from app code. Migrations only.

**External systems:**

- **Cowork Kiwi enrichment skill** (Claude Desktop + Kiwi MCP) — reads `airports` to verify that a Kiwi-sourced origin IATA exists with `region = 'north_america'` before writing the enriched row to `search_cache`. Missing/wrong-region IATAs are silently dropped, so this table is the gate for what Kiwi data ever surfaces in product.

## 8. Changelog

- **2026-05-20** — Added BUR (Hollywood Burbank Airport), LGB (Long Beach Airport), and DAL (Dallas Love Field) to support Cowork's Kiwi enrichment for LA-basin and Dallas-Love-Field origins. NA Tier-1 IATA list now complete (22/22). First handoff doc created under new `/tooling-docs/` convention.
