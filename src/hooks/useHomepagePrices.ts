import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { DestinationMinPrice } from "@/lib/posts/priceCards";

/**
 * Aggregated lowest one-way fares from North America origins, per destination
 * airport, via the homepage_min_prices SECURITY DEFINER function (the raw
 * search_cache table is not anon-readable). Staleness (>21d) and origin
 * filtering are enforced server-side. Errors resolve to null — the trove row
 * renders without prices rather than failing.
 */
export function useHomepagePrices() {
  return useQuery({
    queryKey: ["home", "min-prices"],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<DestinationMinPrice[] | null> => {
      const { data, error } = await supabase.rpc("homepage_min_prices");
      if (error) return null;
      return (data ?? []) as DestinationMinPrice[];
    },
  });
}
