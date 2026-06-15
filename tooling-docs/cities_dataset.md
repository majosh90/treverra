# World-cities reference dataset (`public.cities`)

Powers the **wishlist** autocomplete (account + onboarding) so users can follow cities
that don't have airports — satellites like Évora, Setúbal, Girona. (Origins / "flying from"
deliberately come from the `airports` table instead, since you can only fly from an airport.)

## What's in it
- Source: the [`all-the-cities`](https://www.npmjs.com/package/all-the-cities) npm package
  (GeoNames-derived, population-tagged), with ISO country codes mapped to full names via
  [`countries-list`](https://www.npmjs.com/package/countries-list).
- Cutoff: **population ≥ 15,000** → **24,323 cities**, 209 countries.
- Columns: `name, country, country_code, population, lat, lon` (the `cities` table adds a `uuid` id).

## The Supabase table
Created by migration `supabase/migrations/20260614040000_accounts_cities_reference.sql`:
`public.cities` with a `pg_trgm` GIN index on `name` (fast `ilike` search) and a
`population` index (suggestions are ordered by population desc). RLS: public read only.

## Load / refresh the data
1. **Regenerate the files** (only needed to refresh or change the population cutoff):
   ```bash
   npm i -D all-the-cities countries-list
   node tooling-docs/generate-cities.cjs
   ```
   This rewrites `tooling-docs/cities_import.csv` and `src/lib/accounts/countries.ts`.
   (Edit `MIN_POP` in the script to widen/narrow coverage.)
2. **Load into Supabase** (dev project `treverra-dev`):
   - Table Editor → `cities` table → **Insert → Import data from CSV** → upload
     `tooling-docs/cities_import.csv`. Headers auto-map; `id` generates itself.
   - To replace existing data first: run `truncate public.cities;` in the SQL editor, then import.
3. Commit the regenerated `cities_import.csv` + `countries.ts` so the app's country list and
   the canonical import file stay in sync.

## When to refresh
Rarely — city populations drift slowly. Refresh if you want broader coverage (lower the
cutoff) or to pick up new/renamed places. The dataset is static reference data; no scheduled job.
