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