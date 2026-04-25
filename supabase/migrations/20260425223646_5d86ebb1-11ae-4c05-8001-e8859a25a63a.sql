-- Create search_cache table for server-side caching of flight search results
CREATE TABLE public.search_cache (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  cache_key TEXT NOT NULL UNIQUE,
  destination_iata TEXT NOT NULL,
  region_filter TEXT,
  date_window_bucket TEXT NOT NULL,
  trip_type TEXT NOT NULL,
  results JSONB NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Index for fast cache key lookups
CREATE INDEX idx_search_cache_cache_key ON public.search_cache (cache_key);

-- Index for TTL-style cleanup queries
CREATE INDEX idx_search_cache_updated_at ON public.search_cache (updated_at);

-- Enable RLS — service-role-only access (no policies = no client access)
ALTER TABLE public.search_cache ENABLE ROW LEVEL SECURITY;

-- Reusable timestamp trigger (idempotent create)
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_search_cache_updated_at
BEFORE UPDATE ON public.search_cache
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();