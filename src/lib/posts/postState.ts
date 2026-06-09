// Three-state publish model derived from `published_at` (there is no `status`
// column). The public read gates everywhere use `published_at IS NOT NULL AND
// published_at <= now()`, so a future timestamp is a *scheduled* post: hidden
// from the public until that instant, then live automatically.
//
//   Draft     — published_at IS NULL
//   Scheduled — published_at > now()   (set, but in the future)
//   Live      — published_at <= now()

export type PostState = "draft" | "scheduled" | "live";

export function getPostState(
  publishedAt: string | null | undefined,
  now: Date = new Date(),
): PostState {
  if (!publishedAt) return "draft";
  return new Date(publishedAt).getTime() > now.getTime() ? "scheduled" : "live";
}

export const POST_STATE_LABEL: Record<PostState, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  live: "Live",
};

// Sort weight for the admin list: drafts (need attention) first, then the
// queued schedule, then everything already live.
export const POST_STATE_ORDER: Record<PostState, number> = {
  draft: 0,
  scheduled: 1,
  live: 2,
};
