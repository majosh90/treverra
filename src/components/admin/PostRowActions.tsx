import { useState } from "react";
import { MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  usePublishPost,
  useUnpublishPost,
  useDeletePost,
  type AdminPostRow,
} from "@/hooks/useAdminPostsList";

type DialogKind = "publish" | "unpublish" | "delete" | null;

interface Props {
  post: AdminPostRow;
  onEdit: (id: string) => void;
}

/**
 * Stops the event from bubbling to the parent row/card click handler.
 * Critical: prevents the underlying row click from navigating to the edit
 * view when the user opens the menu or interacts with a confirmation dialog.
 */
function stop(e: React.SyntheticEvent) {
  e.stopPropagation();
}

export function PostRowActions({ post, onEdit }: Props) {
  const [dialog, setDialog] = useState<DialogKind>(null);
  const publish = usePublishPost();
  const unpublish = useUnpublishPost();
  const del = useDeletePost();

  const isPublished = post.published_at !== null;
  const closeDialog = () => setDialog(null);

  const handlePublish = () => {
    publish.mutate(
      { id: post.id },
      {
        onSuccess: () => toast.success("Post published"),
        onError: (e) => toast.error(`Couldn't publish: ${e.message}`),
      },
    );
    closeDialog();
  };

  const handleUnpublish = () => {
    unpublish.mutate(
      { id: post.id },
      {
        onSuccess: () => toast.success("Post unpublished"),
        onError: (e) => toast.error(`Couldn't unpublish: ${e.message}`),
      },
    );
    closeDialog();
  };

  const handleDelete = () => {
    del.mutate(
      { id: post.id },
      {
        onSuccess: () => toast.success("Post deleted"),
        onError: (e) => toast.error(`Couldn't delete: ${e.message}`),
      },
    );
    closeDialog();
  };

  return (
    <div onClick={stop} onPointerDown={stop}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-11 w-11"
            aria-label={`Actions for ${post.title}`}
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onClick={stop}>
          <DropdownMenuItem onSelect={() => onEdit(post.id)}>Edit</DropdownMenuItem>
          {isPublished ? (
            <DropdownMenuItem onSelect={() => setDialog("unpublish")}>
              Unpublish
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => setDialog("publish")}>
              Publish
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onSelect={() => setDialog("delete")}
          >
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog
        open={dialog === "publish"}
        onOpenChange={(o) => !o && closeDialog()}
      >
        <AlertDialogContent onClick={stop} onPointerDown={stop}>
          <AlertDialogHeader>
            <AlertDialogTitle>Publish this post?</AlertDialogTitle>
            <AlertDialogDescription>
              It will become publicly visible at <code>/blog/{post.slug}</code> and
              appear in the sitemap. You can unpublish it later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handlePublish}>Publish</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={dialog === "unpublish"}
        onOpenChange={(o) => !o && closeDialog()}
      >
        <AlertDialogContent onClick={stop} onPointerDown={stop}>
          <AlertDialogHeader>
            <AlertDialogTitle>Unpublish this post?</AlertDialogTitle>
            <AlertDialogDescription>
              It will no longer be publicly visible, but the draft will remain in your admin.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleUnpublish}>
              Unpublish
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={dialog === "delete"}
        onOpenChange={(o) => !o && closeDialog()}
      >
        <AlertDialogContent onClick={stop} onPointerDown={stop}>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this post?</AlertDialogTitle>
            <AlertDialogDescription>
              This can't be undone. The post and all its destination links will be
              permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
