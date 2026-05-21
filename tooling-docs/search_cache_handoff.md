# search_cache

## 1. Purpose

Per-destination, per-region, per-trip-type cache of normalized flight result sets backing the search product. Reads are exact-match-first by `cache_key`, with an overlap-aware fallback for Kiwi-sourced rows whose cached date window contains the user's requested window (TTL fresh). Written by the `search-flights` Edge Function (Travelpayouts + SerpApi results) and by the Cowork-side Kiwi enrichment skill (Kiwi rows via Supabase MCP). RLS-enabled with no policies — service-role only on both reads and writes. TTL = 21 days; staler rows are treated as a miss and refreshed on the next request.

## 2. Columns

| Column | Type | Nullable | Default |
|--------|------|----------|---------|
| id | uuid | NO | `gen_random_uuid()` |
| cache_key | text | NO | — |
| destination_iata | text | NO | — |
| region_filter | text | YES | — |
| date_window_bucket | text | NO | — |
| window_start | date | YES | — |
| window_end | date | YES | — |
| trip_type | text | NO | — |
| results | jsonb | NO | — |
| created_at | timestamptz | NO | `now()` |
| updated_at | timestamptz | NO | `now()` |

`cache_key` shape: `{destination_iata}|{region_filter or "all"}|{date_window_bucket}|{trip_type}`, computed by `computeCacheKey` in the Edge Function. `date_window_bucket` is one of `range_{YYYY-MM-DD}_{YYYY-MM-DD}` (explicit window), `flex_{YYYY-MM-DD}_30d` (open-ended from a start date), or the literal `any` (no dates supplied). `window_start`/`window_end` are populated only on `range_*` keys (NULL on `flex_*`/`any`), and are the substrate for overlap-aware lookup.

`trip_type` ∈ `one_way` | `round_trip`. `region_filter` ∈ `north_america` | `europe` | … | NULL (NULL stored as the literal string `all` inside `cache_key`).

`results` is a JSONB array of `NormalizedResult` objects. The TypeScript shape in `supabase/functions/search-flights/index.ts`:

```ts
interface NormalizedResult {
  origin_iata: string;
  destination_iata: string;
  depart_date: string;          // YYYY-MM-DD
  return_date: string | null;
  price: number;                 // USD
  airline: string | null;        // null for Kiwi rows
  stops: number;
  duration_minutes: number;
  distance_km: number;           // 0 for Kiwi rows
  source: "travelpayouts" | "serpapi" | "kiwi";
}
```

Kiwi rows always carry `airline = null` and `distance_km = 0` — Cowork does not enrich either field. Consumers must tolerate both.

## 3. RLS policies

RLS is **enabled** with **zero policies**. All access is service-role only:

- Edge Function reads and writes via the service-role client.
- Cowork Kiwi enrichment writes via the service-role key over Supabase MCP.
- Anon and authenticated clients cannot read or write this table directly.

There is no public read path. The Edge Function is the only product surface that exposes cache contents to end users.

## 4. Indexes

| Index | Definition |
|-------|------------|
| `search_cache_pkey` | `UNIQUE btree (id)` — primary key |
| `search_cache_cache_key_key` | `UNIQUE btree (cache_key)` — unique constraint, drives exact-match lookup and upserts |
| `idx_search_cache_cache_key` | `btree (cache_key)` — redundant with the unique index; retained from earlier migration; safe to drop in a future cleanup pass |
| `idx_search_cache_updated_at` | `btree (updated_at)` — TTL scans and cache-hygiene queries |
| `search_cache_overlap_idx` | `btree (destination_iata, region_filter, trip_type, window_start, window_end) WHERE window_start IS NOT NULL AND window_end IS NOT NULL` — partial index backing the overlap-aware lookup |

The partial index intentionally excludes `flex`/`any` rows so overlap queries only scan range-bucketed rows.

## 5. Foreign keys

**Outbound (FROM search_cache):** none.

**Inbound (TO search_cache):** none.

**Soft references (no FK constraint):**

- `destination_iata` holds an IATA code that should exist in `airports.iata_code` but is not constrained. The Edge Function and Cowork enrichment both treat unknown IATAs as silent drops via region filtering.
- `results[].origin_iata` / `results[].destination_iata` are unconstrained text. Cowork's Kiwi skill gates origin against `airports.region = 'north_america'` before writing; the Edge Function enriches at read time and drops rows whose IATAs don't resolve.

## 6. Sample row

```json
{
  "id": "6b06122d-5f08-45a1-8f28-1330077693eb",
  "cache_key": "LIS|north_america|range_2026-09-01_2026-09-07|one_way",
  "destination_iata": "LIS",
  "region_filter": "north_america",
  "date_window_bucket": "range_2026-09-01_2026-09-07",
  "window_start": "2026-09-01",
  "window_end": "2026-09-07",
  "trip_type": "one_way",
  "results": [
    {
      "origin_iata": "JFK",
      "destination_iata": "LIS",
      "depart_date": "2026-09-03",
      "return_date": null,
      "price": 402,
      "airline": null,
      "stops": 0,
      "duration_minutes": 430,
      "distance_km": 0,
      "source": "kiwi"
    }
  ],
  "created_at": "2026-05-20T19:47:10.753631+00:00",
  "updated_at": "2026-05-20T19:47:10.753631+00:00"
}
```

## 7. Consumer notes

**Edge Function (`supabase/functions/search-flights/index.ts`) — read + write:**

- Computes `cache_key` from the request, does an exact-match `SELECT ... WHERE cache_key = $1`. Fresh hit (≤ 21d) → returns cached `results`, enriched with airport metadata.
- On exact-match miss for `range_*` queries (and not `force_refresh`), runs an overlap-aware lookup against `search_cache_overlap_idx`:
  `destination_iata`, `region_filter`, `trip_type` equal; `window_start ≤ user.date_start`; `window_end ≥ user.date_end`; `updated_at ≥ now() − TTL`; `results @> '[{"source":"kiwi"}]'`. Orders by `updated_at desc limit 1`. On hit, filters cached `results` to the user's window, logs `Overlap HIT`, and returns them. **No write-back to the exact-match key** — writing the filtered subset under the narrower key would pollute the cache.
- **supabase-js `.contains()` gotcha (verified during Step 5):** the JSONB containment argument must be passed as a JSON **string**, not a JS array/object literal. `.contains("results", [{ source: "kiwi" }])` raises Postgres `22P02 invalid input syntax for type json`. The working form is `.contains("results", JSON.stringify([{ source: "kiwi" }]))`. Preserve the `JSON.stringify` wrapper on any future edits to this query.
- On miss (exact and overlap), fetches upstream (Travelpayouts primary, SerpApi secondary for NA-origin), normalizes to `NormalizedResult`, and upserts a row keyed on `cache_key`. `window_start`/`window_end` are populated for `range_*` keys, NULL for `flex`/`any`.
- The Edge Function never calls Kiwi directly — Treverra doesn't qualify for the Tequila API.
- Overlap-lookup errors are caught and treated as non-fatal: the code falls through to the upstream-fetch path.

**Cowork Kiwi enrichment skill (Claude Desktop + Kiwi MCP + Supabase MCP) — write only:**

- Fetches origins from Kiwi for NA Tier-1 IATAs, gates each origin against `airports.region = 'north_america'`, normalizes to `NormalizedResult` with `source = "kiwi"`, `airline = null`, `distance_km = 0`, and upserts a `search_cache` row per `(destination, region, date_window_bucket, trip_type)` combo.
- Writes rows under both `region_filter = 'north_america'` and `region_filter = NULL` (stored in `cache_key` as `any`) so that both region-scoped and region-agnostic user queries can hit the cache.

**Trigger behavior:**

- `update_search_cache_updated_at` — `BEFORE UPDATE ... FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()`. Every `UPDATE` overwrites `updated_at` to `now()`. Manual `updated_at` manipulation (e.g. for TTL-expiry debugging or staleness simulation) is not possible without disabling the trigger first. Relevant for cache-hygiene work and any future tooling that needs to age rows artificially.

**Overlap-lookup inline contract:**

- Cached window must fully contain the user's window (`window_start ≤ user.date_start AND window_end ≥ user.date_end`).
- Cached row must be TTL-fresh (`updated_at ≥ now() − 21d`).
- Cached row must contain at least one result with `source = "kiwi"`.
- On hit, results are filtered to the user's window before being returned.
- The exact-match `cache_key` is **never** written back from an overlap hit.

## 8. Changelog

- **2026-05-21** — Extended cache TTL from 5d to 21d. Operational change: Cowork enrichment cadence is sporadic, so a single-digit-day TTL caused rows to expire before useful cache coverage accumulated. 21d staleness is acceptable for Treverra's date-flexible discovery use case where most searches look 30+ days out and prices are stable at that horizon. No schema or behavioral change beyond the constant.
- **2026-05-20** — Kiwi-integration build, Items 1–6 of `kiwi_integration_handoff_v1`:
  - **Item 1** — Migration: added `window_start` / `window_end` (date, nullable) and partial index `search_cache_overlap_idx` on `(destination_iata, region_filter, trip_type, window_start, window_end) WHERE both NOT NULL`; backfilled both columns for existing `range_*` rows.
  - **Item 2** — Edge Function upsert now populates `window_start` / `window_end` on `range_*` keys (NULL on `flex_*` / `any`).
  - **Item 3** — Bumped cache TTL from 4d to 5d.
  - **Item 4** — Extended the `source` union to include `"kiwi"` on both `NormalizedResult` (line 58) and `EnrichedResult` (line 470) in the Edge Function.
  - **Item 5** — Wired overlap-aware cache lookup into the Edge Function: exact-match-first, then a Kiwi-restricted overlap query on miss using `.contains("results", JSON.stringify([{ source: "kiwi" }]))`, ordered by `updated_at desc limit 1`, with non-fatal error handling and a single `Overlap HIT` log line. No write-back to the exact-match key. Verified end-to-end via Scenarios A (overlap hit), B (no overlap), C (regression, no Kiwi rows).
  - **Item 6** — First handoff doc for `search_cache` created under the `/tooling-docs/` convention (this file).
  - **Deferred to v1.5:** Item 6 of the original `kiwi_integration_handoff_v1` doc — Kiwi-aware direct-flight comparison — is explicitly out of scope for this build.
