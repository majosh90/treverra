# Kiwi.com cache integration — Items 1–5 + search_cache handoff doc

Backend + docs only. No UI. Item 6 (Kiwi-aware direct-flight comparison) is deferred to v1.5 and explicitly excluded.

## Conflicts and clarifications surfaced before the plan

1. **Column count discrepancy.** The handoff (line 69, 225) says `search_cache` has 8 columns today. The actual live schema has **9**: `id, cache_key, destination_iata, region_filter, date_window_bucket, trip_type, results, created_at, updated_at`. The handoff was off by one (probably didn't count `id`). No action required — Items 1–5 are unaffected — but the new `search_cache_handoff.md` will document the true 11-column post-migration shape (9 existing + `window_start` + `window_end`).
2. **`region_filter IS NOT DISTINCT FROM` in supabase-js.** The handoff (line 115) flags this as uncertain. supabase-js does not expose `IS NOT DISTINCT FROM`. The plan handles it by branching on `origin_region` being defined: `.is("region_filter", null)` when undefined, `.eq("region_filter", origin_region)` when defined. This matches how `computeCacheKey` already distinguishes the two paths.
3. **JSONB containment syntax.** supabase-js `.contains(column, value)` translates to PostgREST `cs.{value}` which maps to the `@>` operator. For a JSONB array of objects, the correct call shape is `.contains("results", [{ source: "kiwi" }])` — pass the array directly, not `JSON.stringify(...)` as the handoff sample shows. Flagged so we verify on first run.
4. **`.order("window_end - window_start", ...)`** in the handoff sample is **not supported** by supabase-js — `.order` only takes column names, not expressions. Plan substitutes `.order("updated_at", { ascending: false }).limit(1)` (freshest overlap wins). If we need tightest-window-first later, we add a generated column or do it in JS after fetching a small N.

## Assumptions about current code state (cited from a fresh read of `supabase/functions/search-flights/index.ts`, 844 lines total)

- `CACHE_TTL_DAYS = 4` at **line 37**. Handoff is correct.
- `NormalizedResult.source: "travelpayouts" | "serpapi"` at **line 58**. Handoff is correct.
- Cache lookup block at **lines 621–649** (handoff said 622–649; off by one because the block starts at the `cacheKey` assignment). The actual exact-match query is at **lines 633–638**.
- Cache upsert block at **lines 680–696** (handoff said 681–696; off by one). Currently writes 6 fields: `cache_key, destination_iata, region_filter, date_window_bucket, trip_type, results`. Does NOT yet write `window_start` / `window_end`.
- `EnrichedResult.source` at **line 470** also has the same `"travelpayouts" | "serpapi"` union — Item 3 must update **both** the `NormalizedResult` interface (line 58) and the `EnrichedResult` type (line 470). The handoff only mentions line 58.
- `computeCacheKey` at **lines 165–182** — produces `range_{YYYY-MM-DD}_{YYYY-MM-DD}` only when both `dateStart` and `dateEnd` are set. So `window_start`/`window_end` should be populated on upsert only in that same case (matches handoff intent).
- The 31-day max-window check is at **line 577**. Confirmed.

## Proposed execution order (matches user's proposal — no disagreement)

```text
Step 1 — Item 1: migration (columns + backfill + partial index)
Step 2 — Item 5: populate window_start/window_end on Edge Function upsert
Step 3 — Item 4: bump CACHE_TTL_DAYS 4 → 5
Step 4 — Item 3: extend source union ("kiwi")
Step 5 — Item 2: overlap-aware cache lookup
Step 6 — Doc: create /tooling-docs/search_cache_handoff.md
```

Reasoning matches the user's: columns must exist before anything writes them; new writes must populate columns before overlap lookup adds any value to Edge-Function-written rows (Cowork rows are the real driver, but symmetry matters); the type union should be correct before code that branches on `source === "kiwi"` lands; overlap logic depends on all of the above; docs describe the final state.

**Silent-failure flag:** if Step 5 (overlap lookup) ships before Step 1 (migration), the query references non-existent columns and the whole search endpoint returns 500. Loud failure — fine. The genuinely silent failure is the reverse: shipping Step 1 + Step 2 without Step 5 means cache rows accumulate window columns that nothing reads — wasted but harmless.

---

## Step 1 — Migration: add overlap-detection columns to `search_cache`

**File:** new migration file under `supabase/migrations/` (Lovable migration tool generates the timestamped filename).
**Change kind:** new SQL migration.

**SQL:**

```sql
ALTER TABLE public.search_cache
  ADD COLUMN window_start date NULL,
  ADD COLUMN window_end   date NULL;

UPDATE public.search_cache
SET
  window_start = (regexp_match(date_window_bucket, '^range_(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})$'))[1]::date,
  window_end   = (regexp_match(date_window_bucket, '^range_(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})$'))[2]::date
WHERE date_window_bucket LIKE 'range_%';

CREATE INDEX search_cache_overlap_idx
  ON public.search_cache (destination_iata, region_filter, trip_type, window_start, window_end)
  WHERE window_start IS NOT NULL AND window_end IS NOT NULL;
```

`flex_*` and `any` rows leave both window columns NULL and are excluded from the partial index.

**Verification (Supabase SQL editor):**

```sql
-- 1. Columns exist
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema='public' AND table_name='search_cache'
  AND column_name IN ('window_start','window_end');

-- 2. Backfill populated only for range_ rows
SELECT date_window_bucket, window_start, window_end
FROM public.search_cache
ORDER BY date_window_bucket
LIMIT 10;

-- 3. Partial index exists
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname='public' AND tablename='search_cache';
```

Expected: two new nullable date columns; `range_*` rows have populated dates matching the bucket string; `flex_*` / `any` rows have NULL; `search_cache_overlap_idx` present with a WHERE clause.

**Depends on:** nothing. **Enables:** Steps 2 and 5.
**Assumption:** the regex matches every existing `range_*` row. Risk is low because `computeCacheKey` is the only writer and emits exactly that format, but worth eyeballing the verification output.

---

## Step 2 — Item 5: populate `window_start` / `window_end` on Edge Function upsert

**File:** `supabase/functions/search-flights/index.ts`
**Scope:** lines **680–696** (the cache upsert block inside the cache-miss path).
**Change kind:** replace (add two fields to the object literal).

**Modified upsert:**

```typescript
const { error: upsertErr } = await supabase
  .from("search_cache")
  .upsert(
    {
      cache_key: cacheKey,
      destination_iata: destination,
      region_filter: origin_region ?? null,
      date_window_bucket: cacheKey.split("|")[2],
      window_start: date_start && date_end ? date_start : null,
      window_end:   date_start && date_end ? date_end   : null,
      trip_type,
      results: baseResults,
    },
    { onConflict: "cache_key" }
  );
```

Window columns are only populated when both dates are present (the `range_*` case), matching the partial index's predicate and the handoff's "NULL for flex_/any" rule.

**Verification (Postman against deployed function):**

Request body:
```json
{ "destination": "LIS", "trip_type": "one_way", "date_start": "2026-08-10", "date_end": "2026-08-17", "origin_region": "north_america" }
```
Then in Supabase SQL editor:
```sql
SELECT cache_key, window_start, window_end, updated_at
FROM public.search_cache
WHERE cache_key = 'LIS|north_america|range_2026-08-10_2026-08-17|one_way';
```
Expected: one row, `window_start=2026-08-10`, `window_end=2026-08-17`, `updated_at` within the last minute.

**Depends on:** Step 1. **Enables:** Step 5 finds Edge-Function-written rows (Cowork rows already qualify once Cowork starts writing).

---

## Step 3 — Item 4: bump `CACHE_TTL_DAYS` from 4 to 5

**File:** `supabase/functions/search-flights/index.ts`
**Scope:** line **37**.
**Change kind:** replace one line.

```typescript
const CACHE_TTL_DAYS = 5;
```

**Verification:** Postman — call the function once to populate a cache row, then in SQL editor backdate it:
```sql
UPDATE public.search_cache
SET updated_at = now() - interval '4 days 12 hours'
WHERE cache_key = '<the key from the previous call>';
```
Call the function again with the same body. Expect Edge Function logs to show `Cache HIT: <key>`. (Before this change the 4.5-day-old row would have been a MISS.)

**Depends on:** nothing. Independent. **Enables:** Step 5 (the overlap query reuses the same `CACHE_TTL_DAYS` constant for its cutoff, so they stay aligned automatically).

---

## Step 4 — Item 3: extend `source` type union to include `"kiwi"`

**File:** `supabase/functions/search-flights/index.ts`
**Scope:** **line 58** (inside `interface NormalizedResult`) **and line 470** (inside the `EnrichedResult` type — the handoff missed this one).
**Change kind:** replace one token on each line.

```typescript
// Line 58
source: "travelpayouts" | "serpapi" | "kiwi";
// Line 470
source: "travelpayouts" | "serpapi" | "kiwi";
```

No runtime behavior change — purely a type-correctness fix so the Step-5 overlap path can assign `kiwi`-sourced rows into `EnrichedResult` without a cast.

**Verification:** the function compiles and deploys without TS errors. No Postman scenario needed beyond a single successful call.

**Depends on:** nothing. **Enables:** clean typing in Step 5.

---

## Step 5 — Item 2: overlap-aware cache lookup

**File:** `supabase/functions/search-flights/index.ts`
**Scope:** insert a new block immediately after the existing exact-match cache lookup at **lines 631–646**, before the `// ----- Fetch base results` comment at line 651. Also adds one `console.log("Overlap HIT: ...")` line (the only added logging — matches the handoff testing requirement #2).
**Change kind:** insert.

**Code shape:**

```typescript
// ----- Overlap fallback for Kiwi-sourced rows (cache miss only, range queries only) -----
if (!cachedBase && !forceRefresh && date_start && date_end) {
  const cutoff = new Date(Date.now() - CACHE_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
  let overlapQuery = supabase
    .from("search_cache")
    .select("results, updated_at, window_start, window_end")
    .eq("destination_iata", destination)
    .eq("trip_type", trip_type)
    .lte("window_start", date_start)
    .gte("window_end", date_end)
    .gte("updated_at", cutoff)
    .contains("results", [{ source: "kiwi" }])  // FLAGGED: verify PostgREST @> on jsonb array
    .order("updated_at", { ascending: false })
    .limit(1);

  overlapQuery = origin_region
    ? overlapQuery.eq("region_filter", origin_region)
    : overlapQuery.is("region_filter", null);

  const { data: overlapRows, error: overlapErr } = await overlapQuery;
  if (overlapErr) {
    console.error("Overlap lookup error (non-fatal):", overlapErr);
  } else if (overlapRows && overlapRows.length > 0) {
    const overlapResults = overlapRows[0].results as NormalizedResult[];
    // Filter to user's exact window — do NOT write back (would pollute exact-match key).
    const windowed = overlapResults.filter(
      (r) => r.depart_date >= date_start && r.depart_date <= date_end
    );
    if (windowed.length > 0) {
      cachedBase = windowed;
      console.log(`Overlap HIT: ${cacheKey} (matched cached window ${overlapRows[0].window_start}..${overlapRows[0].window_end})`);
    }
  }
}
```

After this block, `cachedBase` is non-null in the overlap-hit case and the existing `if (cachedBase) baseResults = cachedBase;` branch (lines 653–654) takes over — meaning no write-back to `search_cache` (good, that's the requirement).

**Uncertainty flags:**
- `.contains("results", [{ source: "kiwi" }])` — supabase-js docs show this shape for JSONB containment but the handoff explicitly flagged it. First Postman scenario below will confirm.
- `.order` cannot take expressions, so the "prefer tighter window" preference from the handoff is dropped in favor of "freshest row wins". Acceptable for v1; revisit if observability shows stale-but-wide overlaps beating fresh-but-tight ones.

**Verification (Postman):**

1. **Setup** — manually insert a Kiwi-shaped row covering a 7-day window:
   ```sql
   INSERT INTO public.search_cache
     (cache_key, destination_iata, region_filter, date_window_bucket,
      window_start, window_end, trip_type, results)
   VALUES (
     'LIS|north_america|range_2026-09-01_2026-09-07|one_way',
     'LIS', 'north_america', 'range_2026-09-01_2026-09-07',
     '2026-09-01', '2026-09-07', 'one_way',
     '[{"origin_iata":"JFK","destination_iata":"LIS","price":402,"depart_date":"2026-09-03","return_date":null,"airline":null,"stops":0,"duration_minutes":430,"distance_km":0,"source":"kiwi"}]'::jsonb
   );
   ```
2. **Scenario A — overlap hit:** POST with a *wider* window that contains the cached one:
   ```json
   { "destination": "LIS", "trip_type": "one_way", "date_start": "2026-09-02", "date_end": "2026-09-06", "origin_region": "north_america" }
   ```
   Expected: response includes the JFK→LIS row with `source: "kiwi"` (after enrichment); Edge Function logs show `Cache MISS` then `Overlap HIT`; no new row written to `search_cache` for the wider key.
3. **Scenario B — no overlap (window not contained):** date_start `2026-08-30`. Expected: `Cache MISS`, no `Overlap HIT`, normal Travelpayouts/SerpApi fetch path, new row written for the new key.
4. **Scenario C — regression:** any destination with no Kiwi rows in cache. Expected: unchanged behavior (cache miss → fetch → write).

**Depends on:** Steps 1, 2, 3, 4. **Enables:** Cowork's v1.2 Kiwi enricher data being readable from the Edge Function.

---

## Step 6 — Documentation: create `/tooling-docs/search_cache_handoff.md`

**File:** new file at `tooling-docs/search_cache_handoff.md`.
**Change kind:** new file. Follows the eight-element structure from `tooling-docs/README.md`, modeled after `airports_handoff.md`.

**Sections (one per heading, in order):**

1. **Purpose** — per-destination, per-region, per-trip-type cache of normalized search results, written by both the `search-flights` Edge Function (Travelpayouts + SerpApi rows) and Cowork-side Kiwi enrichment (Kiwi rows). Service-role-only access. Powers cache-first response in the search product.
2. **Columns** — 11 columns post-migration: `id, cache_key (UNIQUE), destination_iata, region_filter (nullable), date_window_bucket, window_start (nullable date, NEW), window_end (nullable date, NEW), trip_type, results (jsonb), created_at, updated_at`. Include the `NormalizedResult` interface verbatim, with the post-Item-3 union (`travelpayouts | serpapi | kiwi`) and the Kiwi-row caveats (`airline: null`, `distance_km: 0`).
3. **RLS policies** — RLS enabled, **no policies**. All access via service role from the Edge Function and Cowork MCP.
4. **Indexes** — `search_cache_pkey` on `id`, `search_cache_cache_key_key` UNIQUE on `cache_key`, `search_cache_overlap_idx` partial on `(destination_iata, region_filter, trip_type, window_start, window_end) WHERE window_start IS NOT NULL AND window_end IS NOT NULL`. (Verify exact existing index names via `\d search_cache` before writing — names may differ.)
5. **Foreign keys** — none. `destination_iata` is a soft reference to `airports.iata_code` (no FK constraint, per the airports doc's note).
6. **Sample row** — the Kiwi-sourced sample from the Kiwi handoff (lines 322–392), updated to reflect the 11-column shape (add `id` and timestamps for realism).
7. **Consumer notes** — reads/writes:
   - **Reader & writer (Travelpayouts/SerpApi rows):** `supabase/functions/search-flights/index.ts` — exact-match lookup at the cache-lookup block, overlap-aware lookup for Kiwi rows in the same block, upsert in the cache-miss path. TTL = 5 days (`CACHE_TTL_DAYS`).
   - **Writer only (Kiwi rows):** Cowork-side Kiwi enrichment skill via Supabase MCP. Writes `range_*` keys under both `region_filter = 'north_america'` and `region_filter = NULL` so both UI paths hit. Never reads.
   - Overlap-lookup contract documented inline (cached window must contain user window; cached row must have `updated_at` within TTL; at least one result must have `source = 'kiwi'`; matched rows are filtered to user window and **never** written back to the exact-match key).
8. **Changelog** — `2026-05-20 — Added window_start, window_end columns + search_cache_overlap_idx partial index. Bumped CACHE_TTL_DAYS 4 → 5 in Edge Function. Extended NormalizedResult.source union to include "kiwi". Wired overlap-aware cache lookup. (Kiwi integration handoff v1.)`

**Verification (checkpoint):** file exists at `tooling-docs/search_cache_handoff.md`; contains all 8 sections in order; references match the deployed code's final state after Steps 1–5; `tooling-docs/README.md`'s "Current docs" list is **not** edited in this plan (out of scope — README is documentation about the folder, not a manifest the build depends on; can be a tiny follow-up if you want it tracked).

**Depends on:** Steps 1–5 complete and verified (so the doc describes truth, not intent).

---

## Dependency graph

```text
Step 1 (migration) ──┬──> Step 2 (upsert columns)
                     ├──> Step 5 (overlap lookup)
                     └──> Step 6 (docs)
Step 3 (TTL bump) ───────> Step 5 (shares CACHE_TTL_DAYS)
                          ─> Step 6 (docs)
Step 4 (source union) ───> Step 5 (typing)
                          ─> Step 6 (docs)
Step 2 ──────────────────> Step 6 (docs)
Step 5 ──────────────────> Step 6 (docs)
```

Confirms the user-proposed order. The only flexibility is Steps 3 and 4: both are independent of Step 2 and could swap with it freely. Keeping the proposed order anyway because it's coherent (smallest functional changes first, biggest logic change last).

## Explicit out of scope

- **Item 6** — Kiwi-aware direct-flight comparison. Deferred to v1.5.
- Any change to `fetchTravelpayouts`, `fetchSerpApiFanout`, `fetchPriceForOriginDest`, `fetchSerpApiSingle`, or the home-airport enrichment block (lines 743–end).
- Any change to `home_airport` handling, the comparison banner, two-leg math, or `EnrichedResult` fields beyond the `source` union widening.
- Any frontend / UI change.
- Any new monitoring or telemetry beyond the one `Overlap HIT` log line specified in the handoff.
- Editing `tooling-docs/README.md`'s "Current docs" list (can be a follow-up).
- Editing `tooling-docs/coordination-handoffs/kiwi_integration_handoff_v1.md` — that doc is a point-in-time contract and stays as-is; the v1.5 direct-flight decision lives in the next coordination-handoff version, not in v1.
