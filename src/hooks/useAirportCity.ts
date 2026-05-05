import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useAirportCity(iata: string | null | undefined) {
  return useQuery({
    queryKey: ["airport", "city", iata ?? ""],
    enabled: Boolean(iata),
    staleTime: 60 * 60 * 1000,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabase
        .from("airports")
        .select("city")
        .eq("iata_code", iata!)
        .maybeSingle();
      if (error) return null;
      return data?.city ?? null;
    },
  });
}
