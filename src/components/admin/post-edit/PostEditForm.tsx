import { useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { ArrowLeft, Loader2, MoreVertical, Save } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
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
import { cn } from "@/lib/utils";
import { MarkdownRenderer } from "@/components/markdown/MarkdownRenderer";
import { getPostState } from "@/lib/posts/postState";
import { formatArDateTime } from "@/lib/posts/schedule";
import { PostStatusBadge } from "@/components/admin/PostStatusBadge";
import { SchedulePostDialog } from "@/components/admin/SchedulePostDialog";
import { ImageUrlPreview } from "./ImageUrlPreview";
import { ConfirmActionDialog } from "./ConfirmActionDialog";
import { TagChipInput } from "./TagChipInput";
import { FAQRepeatingFieldset } from "./FAQRepeatingFieldset";
import {
  MultiDestinationSelect,
  type DestinationLabel,
} from "./MultiDestinationSelect";
import { SLUG_REGEX, toKebabCase } from "@/lib/posts/slug";
import { checkSlugAvailable } from "@/lib/posts/checkSlugAvailable";
import { adminPostQueryKey } from "@/hooks/useAdminPost";
import { useUnsavedChangesPrompt } from "@/hooks/useUnsavedChangesPrompt";
import {
  formValuesToUpdate,
  rowToFormValues,
  type JoinedAdminPost,
  type PostFormValues,
} from "@/lib/posts/transforms";

const postEditSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200, "Max 200 characters"),
  slug: z
    .string()
    .trim()
    .min(1, "Slug is required")
    .max(100, "Max 100 characters")
    .regex(SLUG_REGEX, "Lowercase letters, numbers, and single hyphens only"),
  body_markdown: z.string().max(100_000),
  meta_description: z.string().max(160, "Max 160 characters").optional().or(z.literal("")),
  hero_image_url: z.string().url("Must be a valid URL").optional().or(z.literal("")),
  og_image_url: z.string().url("Must be a valid URL").optional().or(z.literal("")),
  tags: z
    .array(z.string().min(1, "Tag can't be empty").max(50, "Max 50 characters per tag"))
    .max(20, "Max 20 tags")
    .default([]),
  faqs: z
    .array(
      z.object({
        question: z
          .string()
          .trim()
          .min(1, "Question required")
          .max(300, "Max 300 characters"),
        answer: z
          .string()
          .trim()
          .min(1, "Answer required")
          .max(2000, "Max 2000 characters"),
      }),
    )
    .max(20, "Max 20 FAQs")
    .default([]),
  destinations: z.array(z.string()).default([]),
});

export function PostEditForm({ post }: { post: JoinedAdminPost }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const state = getPostState(post.published_at);

  const initialLabels: DestinationLabel[] = (post.post_destinations ?? []).map((d) => ({
    iata_code: d.iata_code,
    city: d.airports?.city ?? null,
    country: d.airports?.country ?? null,
  }));

  // Treat slug as "touched" only if it diverges from the kebab-cased title
  // (allowing an optional numeric suffix from createDraftPost collision handling).
  const isSlugTouched = useRef<boolean>(
    (() => {
      const slug = post.slug ?? "";
      if (!slug) return false;
      const baseSlug = toKebabCase(post.title ?? "");
      if (!baseSlug) return true;
      return !new RegExp(`^${baseSlug}(-\\d+)?$`).test(slug);
    })(),
  );

  const form = useForm<PostFormValues>({
    resolver: zodResolver(postEditSchema),
    defaultValues: rowToFormValues(post),
    mode: "onSubmit",
  });

  const { isDirty } = form.formState;
  const blocker = useUnsavedChangesPrompt(isDirty);

  // ===== Save mutation =====
  const saveMutation = useMutation({
    mutationFn: async (values: PostFormValues) => {
      const isSlugFree = await checkSlugAvailable(values.slug, post.id);
      if (!isSlugFree) {
        const err = new Error(
          "This slug is already used by another post. Pick a different one.",
        );
        (err as Error & { kind?: string }).kind = "slug-conflict";
        throw err;
      }

      const payload = formValuesToUpdate(values);

      // 1) Update posts row (columns including tags + faqs)
      const { data: updated, error: updateErr } = await supabase
        .from("posts")
        .update(payload.columns)
        .eq("id", post.id)
        .select()
        .single();
      if (updateErr) throw updateErr;

      // 2) Reconcile post_destinations — DB-always read of prev set
      try {
        const { data: prevRows, error: prevErr } = await supabase
          .from("post_destinations")
          .select("iata_code")
          .eq("post_id", post.id);
        if (prevErr) throw prevErr;

        const prevSet = new Set((prevRows ?? []).map((r) => r.iata_code));
        const nextSet = new Set(payload.destinations);
        const toRemove = [...prevSet].filter((i) => !nextSet.has(i));
        const toAdd = [...nextSet].filter((i) => !prevSet.has(i));

        if (toRemove.length > 0) {
          const { error: delErr } = await supabase
            .from("post_destinations")
            .delete()
            .eq("post_id", post.id)
            .in("iata_code", toRemove);
          if (delErr) throw delErr;
        }
        if (toAdd.length > 0) {
          const { error: insErr } = await supabase
            .from("post_destinations")
            .insert(toAdd.map((iata) => ({ post_id: post.id, iata_code: iata })));
          if (insErr) throw insErr;
        }
      } catch (destErr) {
        const err = new Error((destErr as Error).message) as Error & { kind?: string };
        err.kind = "destinations-partial";
        throw err;
      }

      return updated as JoinedAdminPost;
    },
    onMutate: async (values) => {
      await queryClient.cancelQueries({ queryKey: adminPostQueryKey(post.id) });
      const prev = queryClient.getQueryData<JoinedAdminPost>(adminPostQueryKey(post.id));
      if (prev) {
        const synthDest = values.destinations.map((iata) => {
          const existing = prev.post_destinations?.find((d) => d.iata_code === iata);
          return (
            existing ?? {
              iata_code: iata,
              airports: null,
            }
          );
        });
        queryClient.setQueryData<JoinedAdminPost>(adminPostQueryKey(post.id), {
          ...prev,
          title: values.title,
          slug: values.slug,
          body_markdown: values.body_markdown,
          meta_description: values.meta_description || null,
          hero_image_url: values.hero_image_url || null,
          og_image_url: values.og_image_url || null,
          tags: values.tags,
          faqs: values.faqs as unknown as JoinedAdminPost["faqs"],
          post_destinations: synthDest,
        });
      }
      return { prev };
    },
    onError: (err, _values, ctx) => {
      const e = err as Error & { kind?: string };
      if (e.kind === "destinations-partial") {
        // Posts UPDATE succeeded; only destinations failed.
        // Refetch canonical state, but warn the admin.
        queryClient.invalidateQueries({ queryKey: adminPostQueryKey(post.id) });
        queryClient.invalidateQueries({ queryKey: ["admin", "posts"] });
        toast.error(
          "Post saved, but destination changes didn't apply. Try saving again — or check your connection.",
        );
        return;
      }
      if (ctx?.prev) {
        queryClient.setQueryData(adminPostQueryKey(post.id), ctx.prev);
      }
      if (e.kind === "slug-conflict") {
        form.setError("slug", { type: "manual", message: e.message });
        return;
      }
      toast.error(`Couldn't save: ${e.message}`);
    },
    onSuccess: async () => {
      const { data: refreshed } = await supabase
        .from("posts")
        .select("*, post_destinations(iata_code, airports(city, country))")
        .eq("id", post.id)
        .maybeSingle();
      if (refreshed) {
        queryClient.setQueryData(adminPostQueryKey(post.id), refreshed);
        form.reset(rowToFormValues(refreshed as JoinedAdminPost));
      }
      queryClient.invalidateQueries({ queryKey: ["admin", "posts"] });
      toast.success("Draft saved");
    },
  });

  // ===== Publish mutation (saves first) =====
  const publishMutation = useMutation({
    mutationFn: async () => {
      const values = form.getValues();
      const valid = await form.trigger();
      if (!valid) throw new Error("Fix validation errors before publishing");
      await saveMutation.mutateAsync(values);
      const { data, error } = await supabase
        .from("posts")
        .update({ published_at: new Date().toISOString() })
        .eq("id", post.id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminPostQueryKey(post.id) });
      queryClient.invalidateQueries({ queryKey: ["admin", "posts"] });
      toast.success("Post published");
    },
    onError: (err) => {
      if (saveMutation.isError) return;
      toast.error(`Couldn't publish: ${(err as Error).message}`);
    },
  });

  // ===== Schedule mutation (saves first, like publish) =====
  const scheduleMutation = useMutation({
    mutationFn: async (iso: string) => {
      const values = form.getValues();
      const valid = await form.trigger();
      if (!valid) throw new Error("Fix validation errors before scheduling");
      await saveMutation.mutateAsync(values);
      const { data, error } = await supabase
        .from("posts")
        .update({ published_at: iso })
        .eq("id", post.id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_data, iso) => {
      queryClient.invalidateQueries({ queryKey: adminPostQueryKey(post.id) });
      queryClient.invalidateQueries({ queryKey: ["admin", "posts"] });
      toast.success(`Scheduled for ${formatArDateTime(iso)}`);
    },
    onError: (err) => {
      if (saveMutation.isError) return;
      toast.error(`Couldn't schedule: ${(err as Error).message}`);
    },
  });

  // ===== Unpublish / cancel-schedule mutation (both clear published_at) =====
  const unpublishMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase
        .from("posts")
        .update({ published_at: null })
        .eq("id", post.id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminPostQueryKey(post.id) });
      queryClient.invalidateQueries({ queryKey: ["admin", "posts"] });
      toast.success("Moved to draft");
    },
    onError: (err) => {
      toast.error(`Couldn't update: ${(err as Error).message}`);
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    saveMutation.mutate(values);
  });

  // Auto-fill slug from title until user touches the slug field
  const titleValue = form.watch("title");
  useEffect(() => {
    if (isSlugTouched.current) return;
    const next = toKebabCase(titleValue || "");
    if (next !== form.getValues("slug")) {
      form.setValue("slug", next, { shouldDirty: true, shouldValidate: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [titleValue]);

  const metaDesc = form.watch("meta_description") ?? "";
  const heroUrl = form.watch("hero_image_url") ?? "";
  const ogUrl = form.watch("og_image_url") ?? "";
  const bodyMd = form.watch("body_markdown") ?? "";

  const saving = saveMutation.isPending;
  const publishing = publishMutation.isPending;
  const unpublishing = unpublishMutation.isPending;
  const scheduling = scheduleMutation.isPending;
  const anyBusy = saving || publishing || unpublishing || scheduling;

  const scheduleDesktop = (label: string, dialogTitle: string) => (
    <SchedulePostDialog
      publishedAt={post.published_at}
      title={dialogTitle}
      confirmLabel={label.replace("…", "")}
      onConfirm={async (iso) => {
        await scheduleMutation.mutateAsync(iso);
      }}
      trigger={(open) => (
        <Button
          type="button"
          variant="outline"
          className="h-11"
          disabled={anyBusy}
          onClick={open}
        >
          {scheduling && <Loader2 className="h-4 w-4 animate-spin" />}
          {label}
        </Button>
      )}
    />
  );

  const publishDesktop = (label: string, title: string, description: string) => (
    <ConfirmActionDialog
      title={title}
      description={description}
      confirmLabel={label}
      onConfirm={async () => {
        await publishMutation.mutateAsync();
      }}
      trigger={(open) => (
        <Button type="button" variant="secondary" className="h-11" disabled={anyBusy} onClick={open}>
          {publishing && <Loader2 className="h-4 w-4 animate-spin" />}
          {label}
        </Button>
      )}
    />
  );

  const clearDesktop = (label: string, title: string, description: string) => (
    <ConfirmActionDialog
      title={title}
      description={description}
      confirmLabel={label}
      destructive
      onConfirm={async () => {
        await unpublishMutation.mutateAsync();
      }}
      trigger={(open) => (
        <Button
          type="button"
          variant="outline"
          className="h-11 text-muted-foreground"
          disabled={anyBusy}
          onClick={open}
        >
          {unpublishing && <Loader2 className="h-4 w-4 animate-spin" />}
          {label}
        </Button>
      )}
    />
  );

  // ===== Header =====
  const headerActions = (
    <>
      <div className="hidden sm:flex items-center gap-2">
        {state === "scheduled" && post.published_at && (
          <span className="hidden lg:inline text-sm text-primary mr-1">
            Goes live {formatArDateTime(post.published_at)}
          </span>
        )}
        <Button type="button" onClick={onSubmit} disabled={anyBusy} className="h-11">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save draft
        </Button>

        {state === "draft" && (
          <>
            {scheduleDesktop("Schedule…", "Schedule post")}
            {publishDesktop(
              "Publish",
              "Publish this post?",
              "The post will be saved with current changes and become publicly visible.",
            )}
          </>
        )}

        {state === "scheduled" && (
          <>
            {scheduleDesktop("Reschedule…", "Reschedule post")}
            {publishDesktop(
              "Publish now",
              "Publish now instead?",
              "This overrides the schedule and makes the post publicly visible right now.",
            )}
            {clearDesktop(
              "Cancel schedule",
              "Cancel the schedule?",
              "The post will move back to draft and stay hidden. You can schedule or publish it again anytime.",
            )}
          </>
        )}

        {state === "live" &&
          clearDesktop(
            "Unpublish",
            "Unpublish this post?",
            "The post will become a draft and stop showing publicly. Your in-progress edits won't be saved by this action.",
          )}
      </div>

      <div className="flex sm:hidden items-center gap-2">
        <Button type="button" onClick={onSubmit} disabled={anyBusy} className="h-11 flex-1">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" className="h-11 w-11" aria-label="More actions">
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            {state === "draft" && (
              <>
                <ScheduleMenuItem
                  publishedAt={post.published_at}
                  label="Schedule…"
                  dialogTitle="Schedule post"
                  confirmLabel="Schedule"
                  onConfirm={(iso) => scheduleMutation.mutateAsync(iso).then(() => undefined)}
                />
                <PublishMenuItem onConfirm={() => publishMutation.mutateAsync().then(() => undefined)} />
              </>
            )}
            {state === "scheduled" && (
              <>
                <ScheduleMenuItem
                  publishedAt={post.published_at}
                  label="Reschedule…"
                  dialogTitle="Reschedule post"
                  confirmLabel="Reschedule"
                  onConfirm={(iso) => scheduleMutation.mutateAsync(iso).then(() => undefined)}
                />
                <PublishMenuItem
                  label="Publish now"
                  onConfirm={() => publishMutation.mutateAsync().then(() => undefined)}
                />
                <CancelScheduleMenuItem
                  onConfirm={() => unpublishMutation.mutateAsync().then(() => undefined)}
                />
              </>
            )}
            {state === "live" && (
              <UnpublishMenuItem onConfirm={() => unpublishMutation.mutateAsync().then(() => undefined)} />
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="min-h-11 cursor-pointer"
              onSelect={() => navigate("/admin/posts")}
            >
              Back to posts
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </>
  );

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="space-y-6">
        <Button asChild variant="ghost" className="h-11 -ml-2 hidden sm:inline-flex">
          <Link to="/admin/posts">
            <ArrowLeft className="h-4 w-4" />
            Back to posts
          </Link>
        </Button>

        <div className="sticky top-0 z-20 -mx-4 px-4 py-3 bg-background/95 backdrop-blur border-b border-border">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight truncate">
                Edit post
              </h1>
              <PostStatusBadge publishedAt={post.published_at} />
            </div>
            {headerActions}
          </div>
        </div>

        <div className="hidden md:grid md:grid-cols-2 gap-6">
          <FieldsColumn
            form={form}
            isSlugTouched={isSlugTouched}
            metaDesc={metaDesc}
            heroUrl={heroUrl}
            ogUrl={ogUrl}
            initialDestLabels={initialLabels}
          />
          <PreviewColumn body={bodyMd} />
        </div>

        <div className="md:hidden">
          <Tabs defaultValue="edit" className="w-full">
            <TabsList className="grid w-full grid-cols-2 h-11">
              <TabsTrigger value="edit" className="h-9">Edit</TabsTrigger>
              <TabsTrigger value="preview" className="h-9">Preview</TabsTrigger>
            </TabsList>
            <TabsContent value="edit" className="mt-4">
              <FieldsColumn
                form={form}
                isSlugTouched={isSlugTouched}
                metaDesc={metaDesc}
                heroUrl={heroUrl}
                ogUrl={ogUrl}
                initialDestLabels={initialLabels}
              />
            </TabsContent>
            <TabsContent value="preview" className="mt-4">
              <PreviewColumn body={bodyMd} />
            </TabsContent>
          </Tabs>
        </div>
      </form>

      <AlertDialog
        open={blocker.state === "blocked"}
        onOpenChange={(open) => {
          if (!open && blocker.state === "blocked") blocker.reset();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>You have unsaved changes</AlertDialogTitle>
            <AlertDialogDescription>
              Discard your edits and leave this page?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => blocker.state === "blocked" && blocker.reset()}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => blocker.state === "blocked" && blocker.proceed()}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Form>
  );
}

// ===== Sub-components =====

type FormType = ReturnType<typeof useForm<PostFormValues>>;

function FieldsColumn({
  form,
  isSlugTouched,
  metaDesc,
  heroUrl,
  ogUrl,
  initialDestLabels,
}: {
  form: FormType;
  isSlugTouched: React.MutableRefObject<boolean>;
  metaDesc: string;
  heroUrl: string;
  ogUrl: string;
  initialDestLabels: DestinationLabel[];
}) {
  const metaLen = metaDesc.length;
  const metaOver = metaLen > 160;
  const tagsValue = form.watch("tags") ?? [];

  return (
    <div className="space-y-5">
      <FormField
        control={form.control}
        name="title"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Title</FormLabel>
            <FormControl>
              <Input {...field} className="h-11" maxLength={200} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="slug"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Slug</FormLabel>
            <FormControl>
              <Input
                {...field}
                className="h-11 font-mono text-sm"
                maxLength={100}
                onFocus={() => {
                  isSlugTouched.current = true;
                }}
              />
            </FormControl>
            <FormDescription>
              URL path: /blog/<span className="font-mono">{field.value || "your-slug"}</span>
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="meta_description"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Meta description</FormLabel>
            <FormControl>
              <Textarea
                {...field}
                rows={2}
                placeholder="Short summary shown in search results."
              />
            </FormControl>
            <div className="flex justify-between text-xs">
              <FormMessage />
              <span className={cn("text-muted-foreground", metaOver && "text-destructive")}>
                {metaLen}/160
              </span>
            </div>
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="hero_image_url"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Hero image URL</FormLabel>
            <FormControl>
              <Input {...field} className="h-11" placeholder="https://…" />
            </FormControl>
            <ImageUrlPreview url={heroUrl} />
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="og_image_url"
        render={({ field }) => (
          <FormItem>
            <FormLabel>OG image URL</FormLabel>
            <FormControl>
              <Input {...field} className="h-11" placeholder="https://…" />
            </FormControl>
            <ImageUrlPreview url={ogUrl} />
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="body_markdown"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Body (Markdown)</FormLabel>
            <FormControl>
              <Textarea
                {...field}
                className="min-h-[400px] font-mono text-sm"
                placeholder="Write your post in Markdown…"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="destinations"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Destinations</FormLabel>
            <FormControl>
              <MultiDestinationSelect
                value={field.value ?? []}
                onChange={field.onChange}
                initialLabels={initialDestLabels}
              />
            </FormControl>
            <FormDescription>
              Cities this post is about. Determines which search results show a "Why visit?" link to this post.
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="tags"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Tags</FormLabel>
            <FormControl>
              <TagChipInput value={field.value ?? []} onChange={field.onChange} />
            </FormControl>
            <div className="flex justify-between text-xs">
              <FormDescription className="text-xs">
                Press Enter to add a tag. Click X to remove.
              </FormDescription>
              <span
                className={cn(
                  "text-muted-foreground",
                  tagsValue.length > 20 && "text-destructive",
                )}
              >
                {tagsValue.length}/20
              </span>
            </div>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="faqs"
        render={() => (
          <FormItem>
            <FormLabel>FAQs</FormLabel>
            <FormDescription>
              Add common questions and answers. These appear at the bottom of the post and improve search engine visibility.
            </FormDescription>
            <FormControl>
              <div>
                <FAQRepeatingFieldset control={form.control} />
              </div>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
}

function PreviewColumn({ body }: { body: string }) {
  return (
    <div className="space-y-3">
      <div className="text-xs uppercase tracking-widest text-muted-foreground">
        Preview
      </div>
      <div className="rounded-lg border border-border p-4 sm:p-6 bg-card min-h-[400px]">
        {body.trim() ? (
          <MarkdownRenderer source={body} />
        ) : (
          <p className="text-sm text-muted-foreground italic">
            Nothing to preview yet. Start writing in the body field.
          </p>
        )}
      </div>
    </div>
  );
}

function PublishMenuItem({
  onConfirm,
  label = "Publish",
}: {
  onConfirm: () => Promise<void>;
  label?: string;
}) {
  return (
    <ConfirmActionDialog
      title={label === "Publish" ? "Publish this post?" : "Publish now instead?"}
      description={
        label === "Publish"
          ? "The post will be saved with current changes and become publicly visible."
          : "This overrides the schedule and makes the post publicly visible right now."
      }
      confirmLabel={label}
      onConfirm={onConfirm}
      trigger={(open) => (
        <DropdownMenuItem
          className="min-h-11 cursor-pointer"
          onSelect={(e) => {
            e.preventDefault();
            open();
          }}
        >
          {label}
        </DropdownMenuItem>
      )}
    />
  );
}

function ScheduleMenuItem({
  publishedAt,
  label,
  dialogTitle,
  confirmLabel,
  onConfirm,
}: {
  publishedAt: string | null;
  label: string;
  dialogTitle: string;
  confirmLabel: string;
  onConfirm: (iso: string) => Promise<void> | void;
}) {
  return (
    <SchedulePostDialog
      publishedAt={publishedAt}
      title={dialogTitle}
      confirmLabel={confirmLabel}
      onConfirm={onConfirm}
      trigger={(open) => (
        <DropdownMenuItem
          className="min-h-11 cursor-pointer"
          onSelect={(e) => {
            e.preventDefault();
            open();
          }}
        >
          {label}
        </DropdownMenuItem>
      )}
    />
  );
}

function CancelScheduleMenuItem({ onConfirm }: { onConfirm: () => Promise<void> }) {
  return (
    <ConfirmActionDialog
      title="Cancel the schedule?"
      description="The post will move back to draft and stay hidden."
      confirmLabel="Cancel schedule"
      destructive
      onConfirm={onConfirm}
      trigger={(open) => (
        <DropdownMenuItem
          className="min-h-11 cursor-pointer"
          onSelect={(e) => {
            e.preventDefault();
            open();
          }}
        >
          Cancel schedule
        </DropdownMenuItem>
      )}
    />
  );
}

function UnpublishMenuItem({ onConfirm }: { onConfirm: () => Promise<void> }) {
  return (
    <ConfirmActionDialog
      title="Unpublish this post?"
      description="The post will become a draft and stop showing publicly."
      confirmLabel="Unpublish"
      destructive
      onConfirm={onConfirm}
      trigger={(open) => (
        <DropdownMenuItem
          className="min-h-11 cursor-pointer"
          onSelect={(e) => {
            e.preventDefault();
            open();
          }}
        >
          Unpublish
        </DropdownMenuItem>
      )}
    />
  );
}
