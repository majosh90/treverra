import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PostNotFound() {
  return (
    <div className="rounded-lg border border-dashed border-border p-10 sm:p-16 text-center space-y-4">
      <h2 className="text-xl font-semibold">Post not found</h2>
      <p className="text-sm text-muted-foreground max-w-sm mx-auto">
        We couldn't find a post with that ID. It may have been deleted.
      </p>
      <Button asChild className="h-11">
        <Link to="/admin/posts">
          <ArrowLeft className="h-4 w-4" />
          Back to posts
        </Link>
      </Button>
    </div>
  );
}
