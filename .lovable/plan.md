# Step 6 corrections — `search_cache_handoff.md` + verification findings

Apply targeted fixes to `tooling-docs/search_cache_handoff.md` before commit. `tooling-docs/README.md` is unchanged. No source code changes.

## Verification finding (Item 4)

Read `computeCacheKey` in `supabase/functions/search-flights/index.ts` (line 165). Actual behavior:

- `regionPart = region ?? "all"` — NULL region is stored as the literal `"all"`, **not** `"any"`.
- `datePart` is one of: `range_{start}_{end}`, `flex_{periodStart}_30d`, or the literal `"any"` (when both dates are absent).

The current doc is wrong on both counts — it says NULL → `"any"` and lists the flex bucket as just `"flex"`.

## Changes to `tooling-docs/search_cache_handoff.md`

### 1. Section 2 — cache_key wording (Item 4 correction)

Replace the two sentences describing `cache_key` shape and `region_filter` encoding with:

> `cache_key` shape: `{destination_iata}|{region_filter or "all"}|{date_window_bucket}|{trip_type}`, computed by `computeCacheKey` in the Edge Function. `date_window_bucket` is one of `range_{YYYY-MM-DD}_{YYYY-MM-DD}` (explicit window), `flex_{YYYY-MM-DD}_30d` (open-ended from a start date), or the literal `any` (no dates supplied). `window_start`/`window_end` are populated only on `range_*` keys (NULL on `flex_*`/`any`), and are the substrate for overlap-aware lookup.
>
> `trip_type` ∈ `one_way` | `round_trip`. `region_filter` ∈ `north_america` | `europe` | … | NULL (NULL stored as the literal string `all` inside `cache_key`).

### 2. Section 4 — optional polish (Item 5)

Update the `idx_search_cache_cache_key` row's note from:

> retained from earlier migration

to:

> retained from earlier migration; safe to drop in a future cleanup pass

### 3. Section 8 — changelog (Items 1, 2, 3)

Replace the entire 2026-05-20 entry with a corrected sub-list that maps 1:1 to the original kiwi_integration_handoff_v1 items:

> - **2026-05-20** — Kiwi-integration build, Items 1–6 of `kiwi_integration_handoff_v1`:
>   - **Item 1** — Migration: added `window_start` / `window_end` (date, nullable) and partial index `search_cache_overlap_idx` on `(destination_iata, region_filter, trip_type, window_start, window_end) WHERE both NOT NULL`; backfilled both columns for existing `range_*` rows.
>   - **Item 2** — Edge Function upsert now populates `window_start` / `window_end` on `range_*` keys (NULL on `flex_*` / `any`).
>   - **Item 3** — Bumped cache TTL from 4d to 5d.
>   - **Item 4** — Extended the `source` union to include `"kiwi"` on both `NormalizedResult` (line 58) and `EnrichedResult` (line 470) in the Edge Function.
>   - **Item 5** — Wired overlap-aware cache lookup into the Edge Function: exact-match-first, then a Kiwi-restricted overlap query on miss using `.contains("results", JSON.stringify([{ source: "kiwi" }]))`, ordered by `updated_at desc limit 1`, with non-fatal error handling and a single `Overlap HIT` log line. No write-back to the exact-match key. Verified end-to-end via Scenarios A (overlap hit), B (no overlap), C (regression, no Kiwi rows).
>   - **Item 6** — First handoff doc for `search_cache` created under the `/tooling-docs/` convention (this file).
>   - **Deferred to v1.5:** Item 6 of the original `kiwi_integration_handoff_v1` doc — Kiwi-aware direct-flight comparison — is explicitly out of scope for this build.

Note: the original handoff doc had its own "Item 6" (Kiwi-aware direct-flight comparison). To avoid collision with our build-sequence "Item 6 = this doc", the changelog calls out the deferred item by its original-doc name in the deferral line.

## Files touched

- `tooling-docs/search_cache_handoff.md` — three edits above.
- `tooling-docs/README.md` — no change.

## Out of scope

- Any code change to `supabase/functions/search-flights/index.ts`.
- Any database migration.
- Any change to other handoff docs.
