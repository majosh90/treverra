import { formatDistanceToNow } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PostRowActions } from "./PostRowActions";
import { formatPrimaryDestination } from "@/lib/posts/derivePrimaryDestination";
import type { AdminPostRow } from "@/hooks/useAdminPostsList";

interface Props {
  post: AdminPostRow;
  onOpen: (id: string) => void;
}

export function PostListItemMobile({ post, onOpen }: Props) {
  const isPublished = post.published_at !== null;
  return (
    <Card
      className="p-4 cursor-pointer relative"
      onClick={() => onOpen(post.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter") onOpen(post.id);
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-2 pr-2">
          <Badge variant={isPublished ? "default" : "secondary"}>
            {isPublished ? "Published" : "Draft"}
          </Badge>
          <h3 className="text-base font-medium leading-snug truncate">
            {post.title}
          </h3>
          <p className="text-sm text-muted-foreground">
            {formatPrimaryDestination(post.primaryDestination)}
          </p>
          <p className="text-xs text-muted-foreground">
            Edited {formatDistanceToNow(new Date(post.updated_at), { addSuffix: true })}
          </p>
        </div>
        <PostRowActions post={post} onEdit={onOpen} />
      </div>
    </Card>
  );
}
