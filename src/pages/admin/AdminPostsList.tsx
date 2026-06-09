import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { AlertCircle, Plus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PostRowActions } from "@/components/admin/PostRowActions";
import { PostListItemMobile } from "@/components/admin/PostListItemMobile";
import { PostStatusBadge } from "@/components/admin/PostStatusBadge";
import { PostListSkeleton } from "@/components/admin/PostListSkeleton";
import { useAdminPostsList, type AdminPostRow } from "@/hooks/useAdminPostsList";
import { createDraftPost } from "@/lib/posts/createDraftPost";
import { formatPrimaryDestination } from "@/lib/posts/derivePrimaryDestination";
import { getPostState } from "@/lib/posts/postState";
import { formatArDateTime } from "@/lib/posts/schedule";

export default function AdminPostsList() {
  const navigate = useNavigate();
  const { data, isLoading, isError, error, refetch } = useAdminPostsList();
  const [creating, setCreating] = useState(false);

  const goToEdit = (id: string) => navigate(`/admin/posts/${id}`);

  const handleNewPost = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const { id } = await createDraftPost();
      navigate(`/admin/posts/${id}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Unknown error";
      toast.error(`Couldn't create draft: ${msg}`);
      setCreating(false);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Posts</h1>
          <Button
            className="h-11"
            onClick={handleNewPost}
            disabled={creating}
            aria-label="Create new post"
          >
            {creating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            New post
          </Button>
        </div>

        {isLoading && <PostListSkeleton />}

        {isError && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Couldn't load posts</AlertTitle>
            <AlertDescription className="space-y-3">
              <p>{error instanceof Error ? error.message : "Unknown error"}</p>
              <Button variant="outline" className="h-11" onClick={() => refetch()}>
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {!isLoading && !isError && data && data.length === 0 && (
          <EmptyState onCreate={handleNewPost} creating={creating} />
        )}

        {!isLoading && !isError && data && data.length > 0 && (
          <PostsListBody posts={data} onOpen={goToEdit} />
        )}
      </div>
    </AdminLayout>
  );
}

function EmptyState({
  onCreate,
  creating,
}: {
  onCreate: () => void;
  creating: boolean;
}) {
  return (
    <div className="rounded-lg border border-dashed border-border p-10 sm:p-16 text-center space-y-4">
      <h2 className="text-xl font-semibold">No posts yet</h2>
      <p className="text-sm text-muted-foreground max-w-sm mx-auto">
        Create your first post to start publishing destination guides on Treverra.
      </p>
      <Button className="h-11" onClick={onCreate} disabled={creating}>
        {creating ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Plus className="h-4 w-4" />
        )}
        Create your first post
      </Button>
    </div>
  );
}

function PostsListBody({
  posts,
  onOpen,
}: {
  posts: AdminPostRow[];
  onOpen: (id: string) => void;
}) {
  return (
    <>
      {/* Desktop */}
      <div className="hidden sm:block rounded-md border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-28">Status</TableHead>
              <TableHead>Title</TableHead>
              <TableHead>Primary destination</TableHead>
              <TableHead>Last edited</TableHead>
              <TableHead className="w-16 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {posts.map((post) => {
              const isScheduled = getPostState(post.published_at) === "scheduled";
              return (
                <TableRow
                  key={post.id}
                  className="cursor-pointer"
                  onClick={() => onOpen(post.id)}
                >
                  <TableCell>
                    <PostStatusBadge publishedAt={post.published_at} />
                  </TableCell>
                  <TableCell className="font-medium">
                    {post.title}
                    {isScheduled && post.published_at && (
                      <span className="block text-xs font-normal text-primary">
                        Goes live {formatArDateTime(post.published_at)}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatPrimaryDestination(post.primaryDestination)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDistanceToNow(new Date(post.updated_at), {
                      addSuffix: true,
                    })}
                  </TableCell>
                  <TableCell className="text-right">
                    <PostRowActions post={post} onEdit={onOpen} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Mobile */}
      <div className="sm:hidden space-y-3">
        {posts.map((post) => (
          <PostListItemMobile key={post.id} post={post} onOpen={onOpen} />
        ))}
      </div>
    </>
  );
}
