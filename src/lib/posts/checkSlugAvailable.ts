import { supabase } from "@/integrations/supabase/client";

/**
 * Returns true if `slug` is not used by any post other than `excludePostId`.
 * Throws on query error (caller should handle).
 */
export async function checkSlugAvailable(
  slug: string,
  excludePostId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("posts")
    .select("id")
    .eq("slug", slug)
    .neq("id", excludePostId)
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data === null;
}
