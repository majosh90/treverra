import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import type { JoinedAdminPost } from "@/lib/posts/transforms";

export type AdminPost = Database["public"]["Tables"]["posts"]["Row"];

export function adminPostQueryKey(id: string) {
  return ["admin", "post", id] as const;
}

export function useAdminPost(id: string | undefined) {
  return useQuery({
    queryKey: adminPostQueryKey(id ?? ""),
    enabled: Boolean(id),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    queryFn: async (): Promise<JoinedAdminPost | null> => {
      const { data, error } = await supabase
        .from("posts")
        .select("*, post_destinations(iata_code, airports(city, country))")
        .eq("id", id!)
        .order("created_at", { foreignTable: "post_destinations", ascending: true })
        .maybeSingle();

      if (error) throw error;
      return data as JoinedAdminPost | null;
    },
  });
}
