import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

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
    queryFn: async (): Promise<AdminPost | null> => {
      const { data, error } = await supabase
        .from("posts")
        .select("*")
        .eq("id", id!)
        .maybeSingle();

      if (error) throw error;
      return data;
    },
  });
}
