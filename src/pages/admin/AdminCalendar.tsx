import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle } from "lucide-react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card } from "@/components/ui/card";
import { PostStatusBadge } from "@/components/admin/PostStatusBadge";
import { PostListSkeleton } from "@/components/admin/PostListSkeleton";
import { useAdminPostsList, type AdminPostRow } from "@/hooks/useAdminPostsList";
import { getPostState } from "@/lib/posts/postState";
import {
  arDayKey,
  dayKeyToLocalDate,
  formatArDateTime,
  localDayKey,
} from "@/lib/posts/schedule";

export default function AdminCalendar() {
  const navigate = useNavigate();
  const { data, isLoading, isError, error, refetch } = useAdminPostsList();
  const [selected, setSelected] = useState<Date | undefined>(undefined);

  // Only posts with a publish time appear on the calendar (scheduled + live).
  const dated = useMemo(
    () => (data ?? []).filter((p): p is AdminPostRow & { published_at: string } => Boolean(p.published_at)),
    [data],
  );

  const byDay = useMemo(() => {
    const m = new Map<string, AdminPostRow[]>();
    for (const p of dated) {
      const key = arDayKey(p.published_at);
      const arr = m.get(key) ?? [];
      arr.push(p);
      m.set(key, arr);
    }
    return m;
  }, [dated]);

  const scheduledDays = useMemo(
    () =>
      dated
        .filter((p) => getPostState(p.published_at) === "scheduled")
        .map((p) => dayKeyToLocalDate(arDayKey(p.published_at))),
    [dated],
  );
  const liveDays = useMemo(
    () =>
      dated
        .filter((p) => getPostState(p.published_at) === "live")
        .map((p) => dayKeyToLocalDate(arDayKey(p.published_at))),
    [dated],
  );

  const selectedKey = selected ? localDayKey(selected) : null;
  const selectedPosts = selectedKey ? byDay.get(selectedKey) ?? [] : [];

  const upcoming = useMemo(
    () =>
      dated
        .filter((p) => getPostState(p.published_at) === "scheduled")
        .sort((a, b) => a.published_at.localeCompare(b.published_at)),
    [dated],
  );

  const open = (id: string) => navigate(`/admin/posts/${id}`);

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Calendar</h1>
          <Button variant="outline" className="h-11" onClick={() => navigate("/admin/posts")}>
            All posts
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

        {!isLoading && !isError && (
          <div className="grid gap-6 lg:grid-cols-[auto_1fr]">
            <div className="rounded-md border border-border p-2 w-fit">
              <Calendar
                mode="single"
                selected={selected}
                onSelect={setSelected}
                modifiers={{ scheduled: scheduledDays, live: liveDays }}
                modifiersClassNames={{
                  scheduled: "bg-primary/15 text-primary font-semibold rounded-md",
                  live: "underline decoration-dotted underline-offset-4",
                }}
              />
              <div className="px-3 pb-1 pt-2 text-xs text-muted-foreground space-y-1">
                <div>
                  <span className="inline-block h-2 w-2 rounded-full bg-primary/60 mr-1.5 align-middle" />
                  Scheduled (queued)
                </div>
                <div>
                  <span className="inline-block h-2 w-2 rounded-full bg-muted-foreground/50 mr-1.5 align-middle" />
                  Live (published)
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <section className="space-y-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                  {selected
                    ? selected.toLocaleDateString(undefined, {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                      })
                    : "Select a day"}
                </h2>
                {selected && selectedPosts.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    Nothing scheduled or published on this day.
                  </p>
                )}
                <div className="space-y-2">
                  {selectedPosts.map((p) => (
                    <PostDayCard key={p.id} post={p} onOpen={() => open(p.id)} />
                  ))}
                </div>
              </section>

              <section className="space-y-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                  Upcoming scheduled
                </h2>
                {upcoming.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    No posts scheduled. Use “Schedule…” on a draft to queue one.
                  </p>
                )}
                <div className="space-y-2">
                  {upcoming.map((p) => (
                    <PostDayCard key={p.id} post={p} onOpen={() => open(p.id)} />
                  ))}
                </div>
              </section>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

function PostDayCard({ post, onOpen }: { post: AdminPostRow; onOpen: () => void }) {
  return (
    <Card
      className="p-3 cursor-pointer"
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter") onOpen();
      }}
    >
      <div className="flex items-center gap-2">
        <PostStatusBadge publishedAt={post.published_at} />
        <span className="font-medium truncate">{post.title}</span>
      </div>
      {post.published_at && (
        <p className="text-xs text-muted-foreground mt-1">
          {formatArDateTime(post.published_at)}
        </p>
      )}
    </Card>
  );
}
