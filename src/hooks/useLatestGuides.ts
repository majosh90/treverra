import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { BlogListPost } from "@/hooks/useBlogList";

export const LATEST_GUIDES_LIMIT = 3;

/** The N most recent published posts, shaped for BlogPostCard. */
export function useLatestGuides() {
  return useQuery({
    queryKey: ["home", "latest-guides"],
    staleTime: 60_000,
    queryFn: async (): Promise<BlogListPost[]> => {
      const { data, error } = await supabase
        .from("posts")
        .select(
          "id, slug, title, hero_image_url, meta_description, body_markdown, published_at, post_destinations(iata_code, airports(city, country))",
        )
        .not("published_at", "is", null)
        .lte("published_at", new Date().toISOString())
        .order("created_at", { foreignTable: "post_destinations", ascending: true })
        .order("published_at", { ascending: false })
        .limit(LATEST_GUIDES_LIMIT);

      if (error) throw error;
      return (data ?? []) as BlogListPost[];
    },
  });
}
