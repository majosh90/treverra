-- Build 3.1 / coupled change #1: airport → NA sub-region map.
-- Adds airports.region_code, a self-maintaining generated column derived from the
-- IANA `timezone` column. Banding: Eastern Time -> na_east, Central Time -> na_central,
-- Mountain + Pacific (incl. Hawaii/Alaska) -> na_west. Non-NA / unmapped zones -> NULL.
--
-- NA-whole is NOT a region_code value: it maps to the existing `region = 'north_america'`
-- filter that already works today. Nothing reads region_code yet (the search form's finer
-- regions stay gated until the enricher re-keys the cache, per builds.md §Ops detail).
--
-- Reversible: DROP COLUMN airports.region_code;
-- Tradeoff: as a GENERATED column, per-airport overrides aren't possible without altering
-- this CASE in a follow-up migration. Acceptable — banding is purely timezone-deterministic.

ALTER TABLE public.airports
  ADD COLUMN region_code text
  GENERATED ALWAYS AS (
    CASE
      WHEN timezone IN (
        'America/New_York', 'America/Detroit', 'America/Toronto', 'America/Montreal',
        'America/Indiana/Indianapolis', 'America/Cancun', 'America/Halifax'
      ) THEN 'na_east'
      WHEN timezone IN (
        'America/Chicago', 'America/Winnipeg', 'America/Mexico_City',
        'America/Monterrey', 'America/Merida'
      ) THEN 'na_central'
      WHEN timezone IN (
        'America/Los_Angeles', 'America/Vancouver', 'America/Tijuana', 'America/Edmonton',
        'America/Phoenix', 'America/Denver', 'America/Mazatlan',
        'Pacific/Honolulu', 'America/Anchorage'
      ) THEN 'na_west'
      ELSE NULL
    END
  ) STORED;

CREATE INDEX IF NOT EXISTS idx_airports_region_code
  ON public.airports (region_code)
  WHERE region_code IS NOT NULL;
