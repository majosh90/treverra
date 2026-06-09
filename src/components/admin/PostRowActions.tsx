import { useRef, useState } from "react";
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
  useSchedulePost,
  useDeletePost,
  type AdminPostRow,
} from "@/hooks/useAdminPostsList";
import { getPostState } from "@/lib/posts/postState";
import { formatArDateTime } from "@/lib/posts/schedule";
import { SchedulePostDialog } from "./SchedulePostDialog";

type DialogKind = "publish" | "unpublish" | "delete" | "cancelschedule" | null;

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
  const schedule = useSchedulePost();
  const del = useDeletePost();
  const openScheduleRef = useRef<(() => void) | null>(null);

  const state = getPostState(post.published_at);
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
        onSuccess: () => toast.success("Moved to draft"),
        onError: (e) => toast.error(`Couldn't unpublish: ${e.message}`),
      },
    );
    closeDialog();
  };

  const handleCancelSchedule = () => {
    unpublish.mutate(
      { id: post.id },
      {
        onSuccess: () => toast.success("Schedule canceled — moved to draft"),
        onError: (e) => toast.error(`Couldn't cancel schedule: ${e.message}`),
      },
    );
    closeDialog();
  };

  const handleSchedule = async (iso: string) => {
    await schedule.mutateAsync(
      { id: post.id, publishedAt: iso },
      {
        onSuccess: () => toast.success(`Scheduled for ${formatArDateTime(iso)}`),
        onError: (e) => toast.error(`Couldn't schedule: ${e.message}`),
      },
    );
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

          {state === "draft" && (
            <>
              <DropdownMenuItem onSelect={() => setDialog("publish")}>
                Publish now
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openScheduleRef.current?.()}>
                Schedule…
              </DropdownMenuItem>
            </>
          )}

          {state === "scheduled" && (
            <>
              <DropdownMenuItem onSelect={() => openScheduleRef.current?.()}>
                Reschedule…
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialog("publish")}>
                Publish now
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialog("cancelschedule")}>
                Cancel schedule
              </DropdownMenuItem>
            </>
          )}

          {state === "live" && (
            <DropdownMenuItem onSelect={() => setDialog("unpublish")}>
              Unpublish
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

      {/* Schedule / reschedule — opened imperatively from the menu */}
      <SchedulePostDialog
        publishedAt={post.published_at}
        title={state === "scheduled" ? "Reschedule post" : "Schedule post"}
        confirmLabel={state === "scheduled" ? "Reschedule" : "Schedule"}
        onConfirm={handleSchedule}
        trigger={(open) => {
          openScheduleRef.current = open;
          return null;
        }}
      />

      <AlertDialog
        open={dialog === "publish"}
        onOpenChange={(o) => !o && closeDialog()}
      >
        <AlertDialogContent onClick={stop} onPointerDown={stop}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {state === "scheduled" ? "Publish now instead?" : "Publish this post?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {state === "scheduled"
                ? "This overrides the schedule and makes the post publicly visible right now."
                : "It will become publicly visible immediately."}{" "}
              It appears at <code>/blog/{post.slug}</code> and in the sitemap. You
              can unpublish it later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handlePublish}>Publish now</AlertDialogAction>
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
        open={dialog === "cancelschedule"}
        onOpenChange={(o) => !o && closeDialog()}
      >
        <AlertDialogContent onClick={stop} onPointerDown={stop}>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel the schedule?</AlertDialogTitle>
            <AlertDialogDescription>
              The post will move back to draft and stay hidden. You can schedule or
              publish it again anytime.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep schedule</AlertDialogCancel>
            <AlertDialogAction onClick={handleCancelSchedule}>
              Cancel schedule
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
