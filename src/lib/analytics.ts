import { supabase } from "@/integrations/supabase/client";
import type { SearchParams } from "@/components/SearchForm";

/** Map a search's origin to the (tier, value) shape used across the app. */
export function originOf(params: SearchParams): { tier: string | null; value: string | null } {
  if (params.home_airport) return { tier: "airport", value: params.home_airport.iata_code };
  if (params.origin_region) return { tier: "region", value: params.origin_region };
  return { tier: null, value: null };
}

/** Fire-and-forget: record a search for cache/editorial demand signal (Q1). RLS allows anon insert. */
export function logSearchEvent(params: SearchParams, userId: string | null): void {
  const { tier, value } = originOf(params);
  void supabase
    .from("search_events")
    .insert({
      user_id: userId,
      origin_tier: tier,
      origin_value: value,
      destination_iata: params.destination.iata_code,
      date_start: params.date_start ?? null,
      date_end: params.date_end ?? null,
    })
    .then(({ error }) => {
      if (error) console.warn("search_events insert failed:", error.message);
    });
}
