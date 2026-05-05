import { useEffect, useMemo } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
} from "@/components/ui/pagination";
import { buttonVariants } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { AlertCircle } from "lucide-react";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { BlogPostCard } from "@/components/blog/BlogPostCard";
import { BlogListSkeleton } from "@/components/blog/BlogListSkeleton";
import { useBlogList, PAGE_SIZE } from "@/hooks/useBlogList";
import { SITE_NAME, SITE_URL } from "@/lib/seo/constants";

function parsePage(raw: string | null): number {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}

function pageHref(page: number): string {
  return page <= 1 ? "/blog" : `/blog?page=${page}`;
}

function buildPageList(current: number, total: number): (number | "ellipsis")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | "ellipsis")[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push("ellipsis");
  for (let i = start; i <= end; i++) pages.push(i);
  if (end < total - 1) pages.push("ellipsis");
  pages.push(total);
  return pages;
}

export default function BlogList() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const page = parsePage(searchParams.get("page"));

  const { data, isLoading, error, refetch } = useBlogList(page);

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE)),
    [data?.total],
  );

  // Out-of-range guard
  useEffect(() => {
    if (!isLoading && data && data.total > 0 && page > totalPages) {
      navigate("/blog", { replace: true });
    }
  }, [isLoading, data, page, totalPages, navigate]);

  // Scroll-to-top on page change
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [page]);

  const pageList = buildPageList(page, totalPages);

  return (
    <PublicLayout>
      <Helmet>
        <title>Blog — {SITE_NAME}</title>
        <meta
          name="description"
          content="Destination guides for flexible travelers."
        />
        <link rel="canonical" href={`${SITE_URL}/blog`} />
      </Helmet>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
        <header className="mb-8 sm:mb-12">
          <h1 className="text-3xl font-semibold sm:text-4xl">Treverra Blog</h1>
          <p className="mt-2 text-muted-foreground">
            Destination guides for flexible travelers.
          </p>
        </header>

        {isLoading ? (
          <BlogListSkeleton />
        ) : error ? (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Couldn't load posts</AlertTitle>
            <AlertDescription className="flex items-center justify-between gap-4">
              <span>Something went wrong fetching the blog.</span>
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        ) : !data || data.total === 0 ? (
          <div className="mx-auto max-w-md py-16 text-center">
            <h2 className="text-2xl font-semibold">Coming soon</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              We're working on destination guides for flexible travelers. Check
              back soon.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {data.posts.map((p) => (
                <BlogPostCard key={p.id} post={p} />
              ))}
            </div>

            {totalPages > 1 && (
              <Pagination className="mt-12">
                <PaginationContent>
                  <PaginationItem>
                    {page > 1 ? (
                      <Link
                        to={pageHref(page - 1)}
                        aria-label="Previous page"
                        className={cn(
                          buttonVariants({ variant: "ghost", size: "default" }),
                          "gap-1 pl-2.5",
                        )}
                      >
                        <ChevronLeft className="h-4 w-4" />
                        <span>Previous</span>
                      </Link>
                    ) : (
                      <span
                        aria-disabled
                        className={cn(
                          buttonVariants({ variant: "ghost", size: "default" }),
                          "gap-1 pl-2.5 pointer-events-none opacity-50",
                        )}
                      >
                        <ChevronLeft className="h-4 w-4" />
                        <span>Previous</span>
                      </span>
                    )}
                  </PaginationItem>
                  {pageList.map((p, idx) =>
                    p === "ellipsis" ? (
                      <PaginationItem key={`e-${idx}`}>
                        <PaginationEllipsis />
                      </PaginationItem>
                    ) : (
                      <PaginationItem key={p}>
                        <Link
                          to={pageHref(p)}
                          aria-current={p === page ? "page" : undefined}
                          className={cn(
                            buttonVariants({
                              variant: p === page ? "outline" : "ghost",
                              size: "icon",
                            }),
                          )}
                        >
                          {p}
                        </Link>
                      </PaginationItem>
                    ),
                  )}
                  <PaginationItem>
                    {page < totalPages ? (
                      <Link
                        to={pageHref(page + 1)}
                        aria-label="Next page"
                        className={cn(
                          buttonVariants({ variant: "ghost", size: "default" }),
                          "gap-1 pr-2.5",
                        )}
                      >
                        <span>Next</span>
                        <ChevronRight className="h-4 w-4" />
                      </Link>
                    ) : (
                      <span
                        aria-disabled
                        className={cn(
                          buttonVariants({ variant: "ghost", size: "default" }),
                          "gap-1 pr-2.5 pointer-events-none opacity-50",
                        )}
                      >
                        <span>Next</span>
                        <ChevronRight className="h-4 w-4" />
                      </span>
                    )}
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            )}
          </>
        )}
      </div>
    </PublicLayout>
  );
}
