# Treverra — Lovable / Edge Function Handoff: Kiwi.com Cache Integration

**For:** the Claude instance working on the Treverra Lovable codebase (Edge Function, Supabase migrations, frontend)

**From:** Cowork-side Claude (Kiwi enrichment skill workstream)

**Date:** 2026-05-20

**Status:** Required work — must execute before Cowork v1.2 enricher spec drafts against it.

---

## The architectural fact this whole handoff is built on

**The Supabase Edge Function (`supabase/functions/search-flights/index.ts`) will never call Kiwi.com directly.** Treverra does not yet qualify for the Tequila API partnership that would let server-side code make Kiwi calls. The only Kiwi data path Treverra has is the **Kiwi.com MCP connector inside Claude (Cowork)**, which is not callable from Supabase Edge Runtime.

Therefore:

- **Cowork's role:** write Kiwi-sourced rows directly into `search_cache` via the Supabase MCP connector. This is a separate write path from the Edge Function.

- **Edge Function's role:** read Kiwi-sourced cache rows the same way it reads its own self-written rows. Edge Function is **consumer-side only** for Kiwi data.

Do not add Kiwi API calls to `fetchKiwi(...)` alongside `fetchTravelpayouts` and `fetchSerpApiFanout`. Any attempt to do so will fail at runtime.

---

## What this handoff asks you to do

Four code/migration changes, one decision, and one documentation refresh. In rough order:

### Item 1 — Migration: add overlap-detection columns to `search_cache`

The single most important change. Today the Edge Function does exact-string-match cache lookups on `cache_key`. The Cowork enricher writes cache rows in 7-day windows (Kiwi's natural date-flex span). A user search for the same destination with a different window size (3, 11, 15, 31 days) doesn't match the exact key and falls through to upstream fetch — **the Kiwi data is unreachable.**

Fix: add denormalized window-start and window-end columns so the Edge Function can run range queries to find Kiwi rows that **overlap with or contain** the user's requested date window.

```sql

ALTER TABLE search_cache

  ADD COLUMN window_start date NULL,

  ADD COLUMN window_end   date NULL;

-- Backfill from existing date_window_bucket strings

UPDATE search_cache

SET

  window_start = (regexp_match(date_window_bucket, '^range_(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})$'))[1]::date,

  window_end   = (regexp_match(date_window_bucket, '^range_(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})$'))[2]::date

WHERE date_window_bucket LIKE 'range_%';

-- flex_ and any keys leave both columns NULL — they are not eligible for overlap lookup

CREATE INDEX search_cache_overlap_idx

  ON search_cache (destination_iata, region_filter, trip_type, window_start, window_end)

  WHERE window_start IS NOT NULL AND window_end IS NOT NULL;

```

The partial index keeps it small — only date-range rows participate in overlap queries.

**Verify before applying:** run `\d search_cache` in Supabase SQL editor (or use the GitHub connector to read existing migration files) to confirm the current column set matches the 8-column shape this handoff assumes: `id, cache_key, destination_iata, region_filter, date_window_bucket, trip_type, results, created_at, updated_at`. If anything is different, reconcile before running ALTER.

### Item 2 — Code change: overlap-aware cache lookup in the Edge Function

In `supabase/functions/search-flights/index.ts`, update the cache lookup logic (currently lines 622–649). Algorithm:

1. **Try exact-match lookup** (existing behavior). If hit and TTL fresh, return cached.

2. **On exact-match miss, try overlap lookup for Kiwi-sourced rows.** Query for any row in `search_cache` where:

   - `destination_iata` = user's destination

   - `region_filter` is null-equal to the user's `origin_region` (use `IS NOT DISTINCT FROM`)

   - `trip_type` matches

   - `window_start <= user.date_start AND window_end >= user.date_end` (cached window contains user window)

   - `updated_at >= now() - interval '5 days'`

   - At least one row in `results` has `source = 'kiwi'`

3. **If overlap hit:** filter the cached `results` array to only itineraries where `depart_date` falls within the user's window, then proceed to enrichment as if it were a cache hit. Skip the write-back (don't pollute the exact-match key with a filtered subset).

4. **If overlap miss:** fall through to upstream fetch (Travelpayouts + SerpApi) as today.

Suggested SQL for the overlap query (parameterized in supabase-js):

```typescript

const { data: overlapRows } = await supabase

  .from("search_cache")

  .select("results, updated_at, window_start, window_end")

  .eq("destination_iata", destination)

  .eq("trip_type", trip_type)

  .lte("window_start", date_start)

  .gte("window_end", date_end)

  .gte("updated_at", cutoff)

  // region_filter IS NOT DISTINCT FROM origin_region — supabase-js doesn't expose this

  // directly; use .is("region_filter", null) for the "all" case, else .eq()

  .contains("results", JSON.stringify([{ source: "kiwi" }]))  // verify syntax — Supabase JSON containment

  .order("window_end - window_start", { ascending: true })  // prefer tighter (fresher) windows

  .limit(1);

```

The `.contains` syntax in supabase-js may need adjustment — verify the actual API. The goal is to ensure at least one Kiwi-sourced row exists in the cached `results` JSONB array.

**On the augmentation question:** when a row hits exact-match cache AND there's also a Kiwi overlap row that would add data, should we merge? **v1: no.** Exact match wins; Kiwi overlap is fallback only. Reason: merging adds complexity, performance cost, and the dedup-on-write logic that already runs at cache fill time should produce good results for the exact-match path. Revisit in v2 if observability shows users missing Kiwi enrichment.

### Item 3 — Code change: extend the `source` type union

Line 58 of `index.ts`:

```typescript

// Before

source: "travelpayouts" | "serpapi";

// After

source: "travelpayouts" | "serpapi" | "kiwi";

```

No behavioral change — the runtime already accepts arbitrary string values at the JSON layer. The type union update is correctness for future maintainers.

### Item 4 — Code change: bump `CACHE_TTL_DAYS` from 4 to 5

Line 37:

```typescript

const CACHE_TTL_DAYS = 5;

```

The handoff documentation already says 5 days; the code drifted to 4. Aligning them. Also update the overlap query's TTL cutoff in Item 2 to match.

### Item 5 — Code change: populate `window_start` and `window_end` on cache writes

Around line 681–696, when the Edge Function upserts to `search_cache`, add the two new columns:

```typescript

const { error: upsertErr } = await supabase

  .from("search_cache")

  .upsert(

    {

      cache_key: cacheKey,

      destination_iata: destination,

      region_filter: origin_region ?? null,

      date_window_bucket: cacheKey.split("|")[2],

      window_start: date_start ?? null,

      window_end: date_end ?? null,

      trip_type,

      results: baseResults,

    },

    { onConflict: "cache_key" }

  );

```

This makes Edge-Function-written rows also eligible for overlap lookup (useful symmetry, even if the primary use case is Kiwi rows).

### Item 6 — Decision: Kiwi-aware direct-flight comparison

**Current behavior (lines 743–765):** when `home_airport` is set, the function makes a live Travelpayouts call for `home_airport → destination` to populate the `direct_flight` field. For corridors where Travelpayouts returns nothing (observed: JFK→MAD on 2026-07-15), users see no direct comparison even when Kiwi has price data for that exact route.

**Decision needed:** should the Edge Function check `search_cache` for a Kiwi-sourced `home_airport → destination` row before falling back to live Travelpayouts?

If yes, three sub-decisions:

1. **Cache key shape for these rows.** Suggest a new shape like `direct_{home_airport}_{destination}|all|range_X_Y|one_way`, distinct from the gateway-list cache keys. This needs to be communicated back to Cowork so it knows what to write.

2. **Lookup behavior.** Try exact-match first, then overlap lookup (same algorithm as Item 2), then live Travelpayouts fallback.

3. **Augmentation.** If both Kiwi cache and live Travelpayouts return a price, use the cheaper one or always prefer one source.

If no, document the limitation in code comments and in the refreshed handoff doc.

Cowork's recommendation: defer to v1.5 / next iteration. The gateway-list enrichment in Items 1–5 is the bigger win; layering direct-flight on top doubles the spec surface. But the call is yours — if you think direct-flight enrichment matters more than gateway-list enrichment, let Cowork know and Cowork will write the corresponding home-airport corridor rows.

**Whatever you decide, write the decision back into the refreshed handoff doc (Item 7) so Cowork sees it.**

### Item 7 — Documentation refresh

The current `/Treverra/Tooling-Docs/treverra_flight_cache_handoff.md` (or wherever it lives in your project) is partly wrong:

- It described the table schema with only 3 columns (`cache_key`, `results`, `updated_at`). The actual table has 8 columns. After Items 1–5 it'll have 10.

- It said TTL is 5 days. Code said 4. Items 4 fixes the code; the doc is now correct again.

- It described single-date cache key examples in a way that misled the Cowork-side reading. Clarify that cache keys reflect the **user's exact date_start/date_end**, that the Edge Function does NOT widen dates into preset windows, and that Treverra UI typically generates 15-day windows but users can pick 3-day to 31-day ranges (validated against the `diffDays > 31` check at line 577).

- Add a section documenting the new overlap-detection cache behavior.

- Add a section documenting that Kiwi-sourced rows exist alongside Travelpayouts/SerpApi-sourced rows, written exclusively by an external Cowork process.

Use the schema contract in this handoff (below) as the canonical reference.

---

## Schema contract (the API between Lovable and Cowork)

This is what Cowork will write. Lock this and Cowork conforms.

### `search_cache` table schema after migration

| Column | Type | Nullable | Default | Notes |

|---|---|---|---|---|

| `id` | `uuid` | NO | `gen_random_uuid()` | Primary key |

| `cache_key` | `text` | NO | — | UNIQUE constraint; format below |

| `destination_iata` | `text` | NO | — | 3-letter IATA |

| `region_filter` | `text` | YES | NULL | One of the `VALID_REGIONS` constants or NULL |

| `date_window_bucket` | `text` | NO | — | Format below |

| `window_start` | `date` | YES | NULL | NEW. Parsed from `date_window_bucket` for `range_*` keys; NULL for `flex_*` / `any` |

| `window_end` | `date` | YES | NULL | NEW. Same |

| `trip_type` | `text` | NO | — | `one_way` or `round_trip` |

| `results` | `jsonb` | NO | — | Array of `NormalizedResult`; see below |

| `created_at` | `timestamptz` | NO | `now()` | |

| `updated_at` | `timestamptz` | NO | `now()` | Updated on every write |

### `cache_key` format (unchanged)

```

{destination_iata}|{region_filter or "all"}|{date_window_bucket}|{trip_type}

```

Where `date_window_bucket` is:

- `range_{YYYY-MM-DD}_{YYYY-MM-DD}` when both date_start and date_end provided

- `flex_{YYYY-MM-01}_30d` when only date_start provided (first-of-month + 30 days)

- `any` when no dates provided

Cowork will only write `range_*` keys.

### `NormalizedResult` schema inside `results` JSONB

```typescript

interface NormalizedResult {

  origin_iata: string;            // 3-letter IATA

  destination_iata: string;       // 3-letter IATA, matches outer destination_iata

  price: number;                  // USD, integer or float

  depart_date: string;            // YYYY-MM-DD

  return_date: string | null;     // Always null for one_way

  airline: string | null;         // Kiwi MCP doesn't return this — always null for Kiwi rows

  stops: number | null;           // Scalar count: 0 = direct, 1 = one stop

  duration_minutes: number | null;

  distance_km: number;            // 0 if unknown (SerpApi precedent, line 396)

  source: "travelpayouts" | "serpapi" | "kiwi";

}

```

### Sample Kiwi-sourced cache row (for both docs)

```json

{

  "cache_key": "LIS|north_america|range_2026-07-12_2026-07-18|one_way",

  "destination_iata": "LIS",

  "region_filter": "north_america",

  "date_window_bucket": "range_2026-07-12_2026-07-18",

  "window_start": "2026-07-12",

  "window_end": "2026-07-18",

  "trip_type": "one_way",

  "results": [

    {

      "origin_iata": "JFK",

      "destination_iata": "LIS",

      "price": 402,

      "depart_date": "2026-07-12",

      "return_date": null,

      "airline": null,

      "stops": 0,

      "duration_minutes": 430,

      "distance_km": 0,

      "source": "kiwi"

    },

    {

      "origin_iata": "EWR",

      "destination_iata": "LIS",

      "price": 411,

      "depart_date": "2026-07-12",

      "return_date": null,

      "airline": null,

      "stops": 1,

      "duration_minutes": 1075,

      "distance_km": 0,

      "source": "kiwi"

    }

  ]

}

```

Cowork will also write the same data under `region_filter = null` (cache key with `all`) so both user paths are covered.

---

## Process rule going forward — keep this for future Lovable work

**Whenever you make a schema change to a Supabase table** (CREATE TABLE, ALTER TABLE, or any migration file touch), regenerate the table-handoff doc at `/Treverra/Tooling-Docs/<table_name>_handoff.md` before completing the PR. The doc must include:

1. Table name and purpose

2. Full column list (name, type, nullability, default)

3. RLS policies

4. Indexes (including partial indexes)

5. Foreign key relationships

6. One literal sample row in JSON

7. Consumer notes (which code paths and external systems read/write this table — including Cowork enrichment skills)

8. Changelog entry: date, change summary, reason

This is the mechanism by which Cowork-side work stays in sync with Lovable-side work. Without it, Cowork builds against stale assumptions and the kind of triple-mismatch surfaced in the 2026-05-20 Kiwi smoke test happens again.

Suggest adding this rule to the Treverra Claude Chat project's persistent instructions so it survives across sessions.

---

## Pre-flight checklist before starting

Run through this before opening the editor:

1. Verify the current `search_cache` schema matches the 8-column shape this handoff assumes (use Supabase SQL editor or GitHub connector to read migration files).

2. Verify the `airports` table has `iata_code` and `region` columns, and that the Tier-1 NA origin IATAs (JFK, EWR, LGA, LAX, BUR, LGB, SNA, ORD, MDW, MIA, FLL, SFO, OAK, SJC, BOS, IAD, DCA, BWI, ATL, SEA, DFW, DAL) all exist with `region = 'north_america'`. If any are missing, add them — Cowork will write rows with these origin IATAs and the region filter will silently drop unrecognized airports.

3. Confirm the Edge Function's current code state matches what this handoff describes (the file Cowork was working from was uploaded on 2026-05-20).

4. Decide on Item 6 (direct-flight comparison) before starting code work — it affects whether Item 1's migration needs any additional shape.

---

## Testing requirements

Before declaring this work done:

1. **Migration sanity check.** After applying the migration, run:

   ```sql

   SELECT cache_key, window_start, window_end

   FROM search_cache

   WHERE date_window_bucket LIKE 'range_%'

   LIMIT 5;

   ```

   Verify backfill populated correctly. Should see dates parsed out of the `date_window_bucket` strings.

2. **Overlap query smoke test.** Manually insert a Kiwi-shaped row for a known destination/window, then make a Treverra UI search with a wider window covering it. Verify:

   - The cache miss on exact key triggers the overlap fallback

   - The overlap query finds the inserted row

   - The response includes the Kiwi-sourced gateway in the `results` array

   - Logs show "Overlap HIT" or equivalent (add the log line if it doesn't exist)

3. **TTL change verification.** Backdate a cache row to 4.5 days old via SQL. Search for that cache key. Expect cache HIT (not miss) since TTL is now 5. Confirm.

4. **No regression on existing flow.** Make a Treverra UI search for a destination/window with no Kiwi data in cache. Expect normal Travelpayouts + SerpApi fetch and write. Confirm the new `window_start` and `window_end` columns populate correctly on the fresh write.

5. **Integration test (shared with Cowork side).** After Cowork v1.2 ships, run a Treverra UI search hitting a Kiwi-pre-populated destination/window. Verify the gateway-list response includes Kiwi-sourced origins with sensible prices. Cowork owns running this test; you own confirming the response shape is what Cowork expects.

---

## Timeline / coordination

1. **You execute this handoff first.** All five code/migration changes plus the Item 6 decision.

2. **Update the refreshed handoff doc (Item 7)** with the final state, including the Item 6 decision and any deviations from this proposal.

3. **Notify Cowork side** by surfacing the refreshed handoff doc into the Claude.ai project Knowledge that Cowork uses. The Cowork-side Claude waits until that's available before drafting v1.2 of the enricher spec.

4. **Cowork drafts and runs v1.2.** Writes Kiwi rows under both `all` and `north_america` region keys, 7-day windows (or whatever date strategy the v1.2 spec lands on).

5. **Joint integration test** per the section above.

Do not parallelize. The schema contract has to be locked before Cowork writes against it.

---

## Glossary / cross-references

- **Cowork:** Claude Desktop's local-agent-mode environment, where the Kiwi.com MCP connector lives. Separate Claude instance from this Lovable build context.

- **Kiwi-sourced row:** a row in `search_cache` whose `results` array contains at least one element with `source: "kiwi"`. Distinguished from Travelpayouts/SerpApi rows only by the `source` field.

- **Overlap detection:** new cache lookup behavior (Item 2) that finds Kiwi rows whose date window fully contains the user's requested window, when exact-match lookup misses.

- **Gateway-list:** the `results` array in the Edge Function response — list of origin airports / prices for the destination. Separate from the `direct_flight` field.

- **Direct-flight field:** the per-user, live, uncached comparison of `home_airport → destination` price. Today populated by `fetchPriceForOriginDest(home_airport, destination, ...)` at line 751.

- **TIER1_US_ORIGINS:** line 28-31; the 10 US airports SerpApi fans out across when origin_region is undefined or north_america.

---

## What Cowork is waiting for from you

A confirmation message back into the Claude.ai project Knowledge or this conversation thread, including:

1. Confirmation that Items 1–5 are deployed to dev Supabase (project `cxqcdjbuxetwecztmkxe`).

2. The Item 6 decision and, if you opt in, the new cache key shape for direct-flight rows.

3. Any deviations from this handoff (e.g., schema details you changed, alternative implementations).

4. The refreshed handoff doc location.

Once those are in hand, Cowork drafts v1.2 of the enricher spec.
