import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface PostLinkData {
  slug: string;
  title: string;
  published_at: string;
}

type Row = {
  iata_code: string;
  posts: { slug: string; title: string; published_at: string | null } | null;
};

export type PostsByIata = Map<string, PostLinkData[]>;

export function usePostsByDestination() {
  return useQuery<PostsByIata>({
    queryKey: ["blog", "destinations-index"],
    staleTime: 15 * 60 * 1000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const nowIso = new Date().toISOString();
      const { data, error } = await supabase
        .from("post_destinations")
        .select("iata_code, posts!inner(slug, title, published_at)")
        .not("posts.published_at", "is", null)
        .lte("posts.published_at", nowIso);

      if (error) throw error;

      const map: PostsByIata = new Map();
      for (const row of (data ?? []) as unknown as Row[]) {
        if (!row.posts || !row.posts.published_at) continue;
        const entry: PostLinkData = {
          slug: row.posts.slug,
          title: row.posts.title,
          published_at: row.posts.published_at,
        };
        const arr = map.get(row.iata_code);
        if (arr) arr.push(entry);
        else map.set(row.iata_code, [entry]);
      }
      for (const arr of map.values()) {
        arr.sort((a, b) => b.published_at.localeCompare(a.published_at));
      }
      return map;
    },
  });
}
