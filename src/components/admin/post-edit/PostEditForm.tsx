import { useEffect, useRef, useState } from "react";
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
import { ImageUrlPreview } from "./ImageUrlPreview";
import { ConfirmActionDialog } from "./ConfirmActionDialog";
import { SLUG_REGEX, toKebabCase } from "@/lib/posts/slug";
import { checkSlugAvailable } from "@/lib/posts/checkSlugAvailable";
import { adminPostQueryKey, type AdminPost } from "@/hooks/useAdminPost";
import { useUnsavedChangesPrompt } from "@/hooks/useUnsavedChangesPrompt";

const postEditSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200, "Max 200 characters"),
  slug: z
    .string()
    .trim()
    .min(1, "Slug is required")
    .max(100, "Max 100 characters")
    .regex(SLUG_REGEX, "Lowercase letters, numbers, and single hyphens only"),
  body_markdown: z.string().max(100_000),
  meta_description: z
    .string()
    .max(160, "Max 160 characters")
    .optional()
    .or(z.literal("")),
  hero_image_url: z
    .string()
    .url("Must be a valid URL")
    .optional()
    .or(z.literal("")),
  og_image_url: z
    .string()
    .url("Must be a valid URL")
    .optional()
    .or(z.literal("")),
});

type PostEditValues = z.infer<typeof postEditSchema>;

function postToValues(post: AdminPost): PostEditValues {
  return {
    title: post.title ?? "",
    slug: post.slug ?? "",
    body_markdown: post.body_markdown ?? "",
    meta_description: post.meta_description ?? "",
    hero_image_url: post.hero_image_url ?? "",
    og_image_url: post.og_image_url ?? "",
  };
}

export function PostEditForm({ post }: { post: AdminPost }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isPublished = post.published_at !== null;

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

  const form = useForm<PostEditValues>({
    resolver: zodResolver(postEditSchema),
    defaultValues: postToValues(post),
    mode: "onSubmit",
  });

  const { isDirty } = form.formState;
  const blocker = useUnsavedChangesPrompt(isDirty);

  // ===== Save mutation =====
  const saveMutation = useMutation({
    mutationFn: async (values: PostEditValues) => {
      const isSlugFree = await checkSlugAvailable(values.slug, post.id);
      if (!isSlugFree) {
        const err = new Error(
          "This slug is already used by another post. Pick a different one.",
        );
        (err as Error & { kind?: string }).kind = "slug-conflict";
        throw err;
      }
      const { data, error } = await supabase
        .from("posts")
        .update({
          title: values.title.trim(),
          slug: values.slug.trim(),
          body_markdown: values.body_markdown,
          meta_description: values.meta_description || null,
          hero_image_url: values.hero_image_url || null,
          og_image_url: values.og_image_url || null,
        })
        .eq("id", post.id)
        .select()
        .single();
      if (error) throw error;
      return data as AdminPost;
    },
    onMutate: async (values) => {
      await queryClient.cancelQueries({ queryKey: adminPostQueryKey(post.id) });
      const prev = queryClient.getQueryData<AdminPost>(adminPostQueryKey(post.id));
      if (prev) {
        queryClient.setQueryData<AdminPost>(adminPostQueryKey(post.id), {
          ...prev,
          ...values,
          meta_description: values.meta_description || null,
          hero_image_url: values.hero_image_url || null,
          og_image_url: values.og_image_url || null,
        });
      }
      return { prev };
    },
    onError: (err, _values, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(adminPostQueryKey(post.id), ctx.prev);
      }
      const e = err as Error & { kind?: string };
      if (e.kind === "slug-conflict") {
        form.setError("slug", { type: "manual", message: e.message });
        return;
      }
      toast.error(`Couldn't save: ${e.message}`);
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(adminPostQueryKey(post.id), saved);
      queryClient.invalidateQueries({ queryKey: ["admin", "posts"] });
      form.reset(postToValues(saved));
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
      return data as AdminPost;
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(adminPostQueryKey(post.id), saved);
      queryClient.invalidateQueries({ queryKey: ["admin", "posts"] });
      toast.success("Post published");
    },
    onError: (err) => {
      // saveMutation already toasts its own errors; only toast publish-step failures
      if (saveMutation.isError) return;
      toast.error(`Couldn't publish: ${(err as Error).message}`);
    },
  });

  // ===== Unpublish mutation =====
  const unpublishMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase
        .from("posts")
        .update({ published_at: null })
        .eq("id", post.id)
        .select()
        .single();
      if (error) throw error;
      return data as AdminPost;
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(adminPostQueryKey(post.id), saved);
      queryClient.invalidateQueries({ queryKey: ["admin", "posts"] });
      toast.success("Post unpublished");
    },
    onError: (err) => {
      toast.error(`Couldn't unpublish: ${(err as Error).message}`);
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
  const anyBusy = saving || publishing || unpublishing;

  // ===== Header =====
  const headerActions = (
    <>
      {/* Desktop actions */}
      <div className="hidden sm:flex items-center gap-2">
        <Button
          type="button"
          onClick={onSubmit}
          disabled={anyBusy}
          className="h-11"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save draft
        </Button>
        {!isPublished ? (
          <ConfirmActionDialog
            title="Publish this post?"
            description="The post will be saved with current changes and become publicly visible."
            confirmLabel="Publish"
            onConfirm={async () => {
              await publishMutation.mutateAsync();
            }}
            trigger={(open) => (
              <Button
                type="button"
                variant="secondary"
                className="h-11"
                disabled={anyBusy}
                onClick={open}
              >
                {publishing && <Loader2 className="h-4 w-4 animate-spin" />}
                Publish
              </Button>
            )}
          />
        ) : (
          <ConfirmActionDialog
            title="Unpublish this post?"
            description="The post will become a draft and stop showing publicly. Your in-progress edits won't be saved by this action."
            confirmLabel="Unpublish"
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
                Unpublish
              </Button>
            )}
          />
        )}
      </div>

      {/* Mobile actions */}
      <div className="flex sm:hidden items-center gap-2">
        <Button
          type="button"
          onClick={onSubmit}
          disabled={anyBusy}
          className="h-11 flex-1"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              className="h-11 w-11"
              aria-label="More actions"
            >
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            {!isPublished ? (
              <PublishMenuItem
                onConfirm={() => publishMutation.mutateAsync().then(() => undefined)}
              />
            ) : (
              <UnpublishMenuItem
                onConfirm={() => unpublishMutation.mutateAsync().then(() => undefined)}
              />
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
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight truncate">
              Edit post
            </h1>
            {headerActions}
          </div>
        </div>

        {/* Desktop: side-by-side; Mobile: tabs */}
        <div className="hidden md:grid md:grid-cols-2 gap-6">
          <FieldsColumn form={form} isSlugTouched={isSlugTouched} metaDesc={metaDesc} heroUrl={heroUrl} ogUrl={ogUrl} />
          <PreviewColumn body={bodyMd} />
        </div>

        <div className="md:hidden">
          <Tabs defaultValue="edit" className="w-full">
            <TabsList className="grid w-full grid-cols-2 h-11">
              <TabsTrigger value="edit" className="h-9">Edit</TabsTrigger>
              <TabsTrigger value="preview" className="h-9">Preview</TabsTrigger>
            </TabsList>
            <TabsContent value="edit" className="mt-4">
              <FieldsColumn form={form} isSlugTouched={isSlugTouched} metaDesc={metaDesc} heroUrl={heroUrl} ogUrl={ogUrl} />
            </TabsContent>
            <TabsContent value="preview" className="mt-4">
              <PreviewColumn body={bodyMd} />
            </TabsContent>
          </Tabs>
        </div>
      </form>

      {/* Unsaved changes blocker dialog */}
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

type FormType = ReturnType<typeof useForm<PostEditValues>>;

function FieldsColumn({
  form,
  isSlugTouched,
  metaDesc,
  heroUrl,
  ogUrl,
}: {
  form: FormType;
  isSlugTouched: React.MutableRefObject<boolean>;
  metaDesc: string;
  heroUrl: string;
  ogUrl: string;
}) {
  const metaLen = metaDesc.length;
  const metaOver = metaLen > 160;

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

function PublishMenuItem({ onConfirm }: { onConfirm: () => Promise<void> }) {
  return (
    <ConfirmActionDialog
      title="Publish this post?"
      description="The post will be saved with current changes and become publicly visible."
      confirmLabel="Publish"
      onConfirm={onConfirm}
      trigger={(open) => (
        <DropdownMenuItem
          className="min-h-11 cursor-pointer"
          onSelect={(e) => {
            e.preventDefault();
            open();
          }}
        >
          Publish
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
