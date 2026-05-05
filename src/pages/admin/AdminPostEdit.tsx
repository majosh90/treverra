import { AlertCircle } from "lucide-react";
import { useParams } from "react-router-dom";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useAdminPost } from "@/hooks/useAdminPost";
import { PostEditForm } from "@/components/admin/post-edit/PostEditForm";
import { PostEditSkeleton } from "@/components/admin/post-edit/PostEditSkeleton";
import { PostNotFound } from "@/components/admin/post-edit/PostNotFound";

export default function AdminPostEdit() {
  const { id } = useParams<{ id: string }>();
  const { data, isLoading, isError, error, refetch } = useAdminPost(id);

  return (
    <AdminLayout>
      {isLoading && <PostEditSkeleton />}

      {isError && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Couldn't load post</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>{error instanceof Error ? error.message : "Unknown error"}</p>
            <Button variant="outline" className="h-11" onClick={() => refetch()}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {!isLoading && !isError && !data && <PostNotFound />}

      {!isLoading && !isError && data && <PostEditForm key={data.id} post={data} />}
    </AdminLayout>
  );
}
