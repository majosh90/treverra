import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const PAGE_SIZE = 12;

export interface BlogListPost {
  id: string;
  slug: string;
  title: string;
  hero_image_url: string | null;
  meta_description: string | null;
  // TODO (post-v1, when corpus grows): move excerpt to a dedicated column to
  // avoid shipping full body markdown in list payloads.
  body_markdown: string;
  published_at: string;
  post_destinations:
    | { iata_code: string; airports: { city: string | null; country: string | null } | null }[]
    | null;
}

export function useBlogList(page: number) {
  return useQuery({
    queryKey: ["blog", "posts", page],
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      const [postsRes, countRes] = await Promise.all([
        supabase
          .from("posts")
          .select(
            "id, slug, title, hero_image_url, meta_description, body_markdown, published_at, post_destinations(iata_code, airports(city, country))",
          )
          .not("published_at", "is", null)
          .lte("published_at", new Date().toISOString())
          .order("created_at", { foreignTable: "post_destinations", ascending: true })
          .order("published_at", { ascending: false })
          .range(from, to),
        supabase
          .from("posts")
          .select("id", { count: "exact", head: true })
          .not("published_at", "is", null)
          .lte("published_at", new Date().toISOString()),
      ]);

      if (postsRes.error) throw postsRes.error;
      if (countRes.error) throw countRes.error;

      return {
        posts: (postsRes.data ?? []) as BlogListPost[],
        total: countRes.count ?? 0,
      };
    },
  });
}
