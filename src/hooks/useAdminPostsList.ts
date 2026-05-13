import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  derivePrimaryDestination,
  type PostDestinationRow,
  type PrimaryDestination,
} from "@/lib/posts/derivePrimaryDestination";

export const ADMIN_POSTS_QUERY_KEY = ["admin", "posts"] as const;

export interface AdminPostRow {
  id: string;
  slug: string;
  title: string;
  published_at: string | null;
  updated_at: string;
  primaryDestination: PrimaryDestination | null;
}

interface RawPostRow {
  id: string;
  slug: string;
  title: string;
  published_at: string | null;
  updated_at: string;
  post_destinations: PostDestinationRow[] | null;
}

async function fetchAdminPosts(): Promise<AdminPostRow[]> {
  const { data, error } = await supabase
    .from("posts")
    .select(
      `id, slug, title, published_at, updated_at,
       post_destinations ( iata_code, airports ( city, country ) )`,
    )
    .order("created_at", { foreignTable: "post_destinations", ascending: true })
    .order("published_at", { ascending: true, nullsFirst: true })
    .order("updated_at", { ascending: false });

  if (error) throw error;

  return (data as unknown as RawPostRow[]).map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    published_at: row.published_at,
    updated_at: row.updated_at,
    primaryDestination: derivePrimaryDestination(row.post_destinations),
  }));
}

export function useAdminPostsList() {
  return useQuery({
    queryKey: ADMIN_POSTS_QUERY_KEY,
    queryFn: fetchAdminPosts,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}

/* ---------- Mutations ---------- */

function applyPatch(
  prev: AdminPostRow[] | undefined,
  id: string,
  patch: Partial<AdminPostRow>,
): AdminPostRow[] | undefined {
  if (!prev) return prev;
  return prev.map((p) => (p.id === id ? { ...p, ...patch } : p));
}

function removeRow(
  prev: AdminPostRow[] | undefined,
  id: string,
): AdminPostRow[] | undefined {
  if (!prev) return prev;
  return prev.filter((p) => p.id !== id);
}

interface MutationCtx {
  previous: AdminPostRow[] | undefined;
}

function usePostMutation<TArgs extends { id: string }>(
  mutationFn: (args: TArgs) => Promise<unknown>,
  optimistic: (
    prev: AdminPostRow[] | undefined,
    args: TArgs,
  ) => AdminPostRow[] | undefined,
) {
  const qc = useQueryClient();
  return useMutation<unknown, Error, TArgs, MutationCtx>({
    mutationFn,
    onMutate: async (args) => {
      await qc.cancelQueries({ queryKey: ADMIN_POSTS_QUERY_KEY });
      const previous = qc.getQueryData<AdminPostRow[]>(ADMIN_POSTS_QUERY_KEY);
      qc.setQueryData<AdminPostRow[]>(ADMIN_POSTS_QUERY_KEY, (prev) =>
        optimistic(prev, args),
      );
      return { previous };
    },
    onError: (_err, _args, ctx) => {
      if (ctx?.previous) {
        qc.setQueryData(ADMIN_POSTS_QUERY_KEY, ctx.previous);
      }
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ADMIN_POSTS_QUERY_KEY });
    },
  });
}

export function usePublishPost() {
  return usePostMutation<{ id: string }>(
    async ({ id }) => {
      const { error } = await supabase
        .from("posts")
        .update({ published_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    (prev, { id }) =>
      applyPatch(prev, id, { published_at: new Date().toISOString() }),
  );
}

export function useUnpublishPost() {
  return usePostMutation<{ id: string }>(
    async ({ id }) => {
      const { error } = await supabase
        .from("posts")
        .update({ published_at: null })
        .eq("id", id);
      if (error) throw error;
    },
    (prev, { id }) => applyPatch(prev, id, { published_at: null }),
  );
}

export function useDeletePost() {
  return usePostMutation<{ id: string }>(
    async ({ id }) => {
      const { error } = await supabase.from("posts").delete().eq("id", id);
      if (error) throw error;
    },
    (prev, { id }) => removeRow(prev, id),
  );
}
