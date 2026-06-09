import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { getPostState, POST_STATE_LABEL, type PostState } from "@/lib/posts/postState";

const VARIANT: Record<PostState, "default" | "secondary" | "outline"> = {
  draft: "secondary",
  scheduled: "outline",
  live: "default",
};

// Scheduled gets a primary-tinted outline so it reads as distinct from both the
// grey Draft and the solid Live.
const EXTRA: Record<PostState, string> = {
  draft: "",
  scheduled: "border-primary/50 text-primary",
  live: "",
};

export function PostStatusBadge({
  publishedAt,
  className,
}: {
  publishedAt: string | null;
  className?: string;
}) {
  const state = getPostState(publishedAt);
  return (
    <Badge variant={VARIANT[state]} className={cn(EXTRA[state], className)}>
      {POST_STATE_LABEL[state]}
    </Badge>
  );
}
