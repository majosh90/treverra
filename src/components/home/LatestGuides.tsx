import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { BlogPostCard } from "@/components/blog/BlogPostCard";
import { useLatestGuides, LATEST_GUIDES_LIMIT } from "@/hooks/useLatestGuides";

export function LatestGuides() {
  const { data: posts, isLoading, error } = useLatestGuides();

  if (error) return null;
  if (!isLoading && (!posts || posts.length === 0)) return null;

  return (
    <section aria-labelledby="latest-guides-heading" className="mx-auto w-full max-w-6xl px-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="latest-guides-heading" className="text-2xl font-medium text-foreground">
          Latest guides
        </h2>
        <Link
          to="/blog"
          className="group inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          All guides
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link>
      </div>
      <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {isLoading
          ? Array.from({ length: LATEST_GUIDES_LIMIT }).map((_, i) => (
              <div key={i}>
                <Skeleton className="aspect-video w-full rounded-lg" />
                <Skeleton className="mt-3 h-5 w-3/4" />
                <Skeleton className="mt-2 h-4 w-full" />
              </div>
            ))
          : posts?.map((post) => <BlogPostCard key={post.id} post={post} />)}
      </div>
    </section>
  );
}
