import { Link } from "react-router-dom";
import { format, formatDistanceToNow, differenceInDays, parseISO } from "date-fns";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AspectRatio } from "@/components/ui/aspect-ratio";
import { ImageOff } from "lucide-react";
import { deriveExcerpt } from "@/lib/posts/deriveExcerpt";
import {
  derivePrimaryDestination,
  formatPrimaryDestination,
} from "@/lib/posts/derivePrimaryDestination";
import type { BlogListPost } from "@/hooks/useBlogList";

function formatPublished(iso: string): string {
  const d = parseISO(iso);
  if (Number.isNaN(d.getTime())) return "";
  return differenceInDays(new Date(), d) < 14
    ? `${formatDistanceToNow(d, { addSuffix: true })}`
    : format(d, "MMM d, yyyy");
}

export function BlogPostCard({ post }: { post: BlogListPost }) {
  const primary = derivePrimaryDestination(post.post_destinations);
  const excerpt = post.meta_description?.trim() || deriveExcerpt(post.body_markdown);

  return (
    <Link
      to={`/blog/${post.slug}`}
      className="group block rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      aria-label={post.title}
    >
      <Card className="h-full overflow-hidden transition-shadow group-hover:shadow-md">
        <AspectRatio ratio={16 / 9} className="bg-muted">
          {post.hero_image_url ? (
            <img
              src={post.hero_image_url}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.visibility = "hidden";
              }}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-muted-foreground">
              <ImageOff className="h-8 w-8" aria-hidden />
            </div>
          )}
        </AspectRatio>
        <CardContent className="p-5 space-y-2">
          {primary && (
            <Badge variant="secondary" className="font-normal">
              {formatPrimaryDestination(primary)}
            </Badge>
          )}
          <h2 className="text-xl font-semibold leading-snug group-hover:underline">
            {post.title}
          </h2>
          {excerpt && (
            <p className="text-sm text-muted-foreground line-clamp-3">{excerpt}</p>
          )}
          <p className="text-xs text-muted-foreground pt-1">
            {formatPublished(post.published_at)}
          </p>
        </CardContent>
      </Card>
    </Link>
  );
}

export default BlogPostCard;
