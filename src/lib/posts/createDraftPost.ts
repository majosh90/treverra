import { supabase } from "@/integrations/supabase/client";

const BASE_SLUG = "untitled-post";
const MAX_RETRIES = 5;

function buildCandidateSlugs(): string[] {
  const candidates: string[] = [BASE_SLUG];
  for (let i = 2; i <= MAX_RETRIES; i++) {
    candidates.push(`${BASE_SLUG}-${i}`);
  }
  return candidates;
}

/**
 * Inserts an empty draft post and returns its id.
 * Slug-conflict strategy:
 *   1. Try untitled-post, untitled-post-2, … untitled-post-5.
 *   2. If all five collide, fall back to untitled-post-{base36 timestamp}.
 */
export async function createDraftPost(): Promise<{ id: string }> {
  const candidates = buildCandidateSlugs();

  const { data: existing, error: selectError } = await supabase
    .from("posts")
    .select("slug")
    .in("slug", candidates);

  if (selectError) throw selectError;

  const taken = new Set((existing ?? []).map((r) => r.slug));
  const available = candidates.find((c) => !taken.has(c));
  const slug = available ?? `${BASE_SLUG}-${Date.now().toString(36)}`;

  const { data: userData } = await supabase.auth.getUser();
  const created_by = userData.user?.id ?? null;

  const { data, error } = await supabase
    .from("posts")
    .insert({
      slug,
      title: "Untitled post",
      body_markdown: "",
      published_at: null,
      created_by,
    })
    .select("id")
    .single();

  if (error) throw error;
  return { id: data.id };
}
