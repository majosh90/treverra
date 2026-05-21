# Bump cache TTL 5d → 21d

Operational change: extend `search_cache` TTL so sporadic Cowork Kiwi enrichment can accumulate coverage. No schema or behavioral change beyond the constant.

## Edits

### 1. `supabase/functions/search-flights/index.ts` (line 37)

```diff
-const CACHE_TTL_DAYS = 5;
+const CACHE_TTL_DAYS = 21;
```

Single-line change. Overlap-lookup cutoff (lines 632, 654) reuses the constant — inherits new TTL automatically. No other edits.

### 2. `tooling-docs/search_cache_handoff.md`

Four in-place TTL references (line numbers from current file):

- **L5 (Section 1, Purpose):** `TTL = 5 days` → `TTL = 21 days`
- **L114 (Section 7, Edge Function bullet):** `Fresh hit (≤ 5d)` → `Fresh hit (≤ 21d)`
- **L134 (Section 7, overlap contract):** `updated_at ≥ now() − 5d` → `updated_at ≥ now() − 21d`
- **L144 (Section 8, existing 2026-05-20 Item 3):** untouched — that's the historical 4d→5d bump and stays as-is per requirement 7.

Also verified: no other `5d` / `5 days` / `TTL = 5` strings in the doc.

### 3. New changelog entry (prepend above 2026-05-20 in Section 8)

```
- **2026-05-21** — Extended cache TTL from 5d to 21d. Operational change: Cowork enrichment cadence is sporadic, so a single-digit-day TTL caused rows to expire before useful cache coverage accumulated. 21d staleness is acceptable for Treverra's date-flexible discovery use case where most searches look 30+ days out and prices are stable at that horizon. No schema or behavioral change beyond the constant.
```

## Not touched

- `tooling-docs/README.md`
- `tooling-docs/coordination-handoffs/kiwi_integration_handoff_v1.md`
- Knowledge Base (user updates KB v7 manually)
- Any schema / migration / UI / logging

## Deploy

After approval: apply edits, then deploy `search-flights` to treverra-dev. Show diff inline before deploy.
