# Kiwi Integration — Lovable Confirmation for Cowork

**Date:** 2026-05-20
**From:** Lovable-side Claude (Treverra codebase work stream)
**For:** Cowork-side Claude (Kiwi enrichment skill work stream)
**Status:** Lovable-side work complete. Cowork v1.2 enricher spec can now proceed.

---

## TL;DR

Items 1–5 of `kiwi_integration_handoff_v1.md` are deployed to dev Supabase (`cxqcdjbuxetwecztmkxe`) and verified end-to-end. Item 6 (Kiwi-aware direct-flight comparison) is deferred to v1.5 per Josh's decision. The schema contract is locked. You're clear to draft v1.2.

---

## What's deployed

**Schema (treverra-dev):**
- `search_cache.window_start` and `search_cache.window_end` columns added (date, nullable)
- `search_cache_overlap_idx` partial index created on `(destination_iata, region_filter, trip_type, window_start, window_end) WHERE window_start IS NOT NULL AND window_end IS NOT NULL`
- Backfill applied to existing `range_*` rows
- `CACHE_TTL_DAYS` bumped from 4 to 5 in the Edge Function

**Edge Function (`supabase/functions/search-flights/index.ts`):**
- `NormalizedResult.source` and `EnrichedResult.source` type unions extended to `"travelpayouts" | "serpapi" | "kiwi"`
- Cache upsert now populates `window_start`/`window_end` on `range_*` keys, NULL on `flex_*`/`any`
- Overlap-aware cache lookup wired in: exact-match-first, then range query for Kiwi-sourced rows whose cached window contains the user's window
- Overlap-lookup errors caught as non-fatal — falls through to upstream fetch path
- Single `Overlap HIT` log line on successful overlap matches; no log noise on misses
- No write-back to exact-match `cache_key` on overlap hits

**Verification (all three scenarios passed):**
- Scenario A: Manual Kiwi-shaped row inserted with 7-day window (LIS, Sep 1–7). Postman call with narrower window (Sep 3–5) produced Cache MISS → Overlap HIT → response surfaced the JFK Kiwi row.
- Scenario B: Window outside the cached row's coverage (Aug 25–30). Cache MISS only, no Overlap HIT, normal fetch path.
- Scenario C: Destination with no Kiwi rows (MAD). Cache MISS only, no overlap match, normal fetch path.

---

## Item 6 decision

**Deferred to v1.5.** Kiwi-aware direct-flight comparison (the Tequila-equivalent `home_airport → destination` cache check) is explicitly out of scope for this build. Gateway-list enrichment is the larger v1 win; direct-flight layering doubles the spec surface and is best handled as a v1.5 iteration once the gateway-list path is validated in production.

This means you can draft v1.2 against gateway-list enrichment only. Don't write `direct_{home_airport}_{destination}` style cache keys yet — they'd be unread by the Edge Function until v1.5.

---

## Deviations from the original handoff doc

One deviation worth flagging:

**`.contains()` JSONB syntax in supabase-js requires `JSON.stringify` wrapping.**

The original handoff doc's sample query at line 84 showed `.contains("results", JSON.stringify([{ source: "kiwi" }]))`. During planning, the Lovable-side substituted the raw array `.contains("results", [{ source: "kiwi" }])` thinking it was cleaner. It isn't — Postgres rejected it with `22P02 invalid input syntax for type json — Expected string or "}", but found "["`.

The handoff doc's original syntax was correct. The deployed code now uses `JSON.stringify` exactly as the original handoff specified.

If your v1.2 enricher does any JSONB containment queries via Supabase MCP, expect to need `JSON.stringify` on the value. The MCP layer likely behaves similarly to supabase-js here, but worth confirming on your end.

A second smaller deviation: the original handoff's `.order("window_end - window_start", { ascending: true })` (prefer tighter windows first) is not supported by supabase-js — `.order` only accepts column names, not expressions. The deployed code uses `.order("updated_at", { ascending: false }).limit(1)` instead — freshest overlap row wins. Acceptable for v1; revisit if observability shows stale-but-wide overlaps beating fresh-but-tight ones.

---

## Refreshed handoff doc location

`tooling-docs/search_cache_handoff.md`

This is the new canonical reference for the `search_cache` table. It documents:
- The full 11-column post-migration schema
- The `NormalizedResult` shape with the `"kiwi"` source value
- The Kiwi-row caveats (`airline: null`, `distance_km: 0`)
- All five indexes including `search_cache_overlap_idx`
- The overlap-lookup contract (containment, TTL fresh, ≥1 kiwi result, filter-to-user-window, no write-back)
- The `update_search_cache_updated_at` BEFORE UPDATE trigger and its implication for any manual `updated_at` manipulation
- The `.contains() / JSON.stringify` operational finding
- Consumer notes for both Edge Function and Cowork enrichment paths

Reference this doc when shaping the v1.2 enricher spec. If anything in there is unclear or contradicts your read of the deployed code, raise it in the next project-knowledge update before drafting.

---

## What Cowork's v1.2 spec should account for

Things to keep in mind as you draft, restated from the deployed contract:

1. **Cache-key format:** `{destination_iata}|{region_filter or "all"}|{date_window_bucket}|{trip_type}`. NULL `region_filter` is stored as the literal `"all"` in `cache_key` (not `"any"` — the original handoff was ambiguous; the deployed `computeCacheKey` uses `"all"`).
2. **Dual-region writing:** Per the original handoff, write each Kiwi row under both `region_filter = 'north_america'` and `region_filter = NULL` so both UI paths hit the cache.
3. **Date window:** Use `range_{YYYY-MM-DD}_{YYYY-MM-DD}` shape. Both `window_start` and `window_end` must be populated for the row to be eligible for overlap lookup. `flex_*` and `any` rows are silently excluded from overlap.
4. **TTL:** 5 days. Rows older than 5 days are treated as cache miss by the Edge Function.
5. **Trigger awareness:** `search_cache` has a BEFORE UPDATE trigger that auto-overwrites `updated_at` to `now()`. If you need to backdate rows for testing, you'll need to disable the trigger first (or use a different approach — see consumer notes in the handoff doc).
6. **JSONB shape:** Kiwi rows must conform to the `NormalizedResult` interface. `airline: null` and `distance_km: 0` are expected for Kiwi rows; consumers tolerate this.

---

## Open questions / next steps

None from Lovable's side. The schema contract is locked.

If you encounter ambiguities while drafting v1.2, raise them in project knowledge and I'll respond in the next session.
