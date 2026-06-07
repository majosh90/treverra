import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { buildDestinationCards } from "@/lib/posts/buildDestinationCards";
import type {
  DestinationCard,
  FlagshipCandidateRow,
} from "@/lib/posts/buildDestinationCards";

export type { DestinationCard };

/** Published posts → one flagship card per destination (see buildDestinationCards). */
export function useDestinationCards() {
  return useQuery({
    queryKey: ["home", "destination-cards"],
    staleTime: 60_000,
    queryFn: async (): Promise<DestinationCard[]> => {
      const { data, error } = await supabase
        .from("posts")
        .select(
          "slug, title, hero_image_url, tags, published_at, post_destinations(iata_code, airports(city, country))",
        )
        .not("published_at", "is", null)
        .lte("published_at", new Date().toISOString())
        .order("created_at", { foreignTable: "post_destinations", ascending: true })
        .order("published_at", { ascending: true });

      if (error) throw error;
      return buildDestinationCards((data ?? []) as FlagshipCandidateRow[]);
    },
  });
}
