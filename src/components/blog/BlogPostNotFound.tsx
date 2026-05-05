import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";

export function BlogPostNotFound() {
  return (
    <>
      <Helmet>
        <title>Not found — Treverra</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
          <FileQuestion className="h-6 w-6 text-muted-foreground" aria-hidden />
        </div>
        <h1 className="text-2xl font-semibold">Post not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          It may have been moved or unpublished.
        </p>
        <Button asChild className="mt-6 min-h-11">
          <Link to="/blog">Back to blog</Link>
        </Button>
      </div>
    </>
  );
}

export default BlogPostNotFound;
