import type { Json } from "@/integrations/supabase/types";
import type { AdminPost } from "@/hooks/useAdminPost";

export interface JoinedDestinationRow {
  iata_code: string;
  airports: { city: string | null; country: string | null } | null;
}

export interface JoinedAdminPost extends AdminPost {
  post_destinations: JoinedDestinationRow[] | null;
}

export interface FAQItem {
  question: string;
  answer: string;
}

export interface PostFormValues {
  title: string;
  slug: string;
  body_markdown: string;
  meta_description: string;
  hero_image_url: string;
  og_image_url: string;
  tags: string[];
  faqs: FAQItem[];
  destinations: string[]; // IATA codes
}

function parseFaqs(raw: unknown): FAQItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (x): x is { question: unknown; answer: unknown } =>
        typeof x === "object" && x !== null && "question" in x && "answer" in x,
    )
    .map((x) => ({
      question: typeof x.question === "string" ? x.question : "",
      answer: typeof x.answer === "string" ? x.answer : "",
    }));
}

export function rowToFormValues(post: JoinedAdminPost): PostFormValues {
  return {
    title: post.title ?? "",
    slug: post.slug ?? "",
    body_markdown: post.body_markdown ?? "",
    meta_description: post.meta_description ?? "",
    hero_image_url: post.hero_image_url ?? "",
    og_image_url: post.og_image_url ?? "",
    tags: post.tags ?? [],
    faqs: parseFaqs(post.faqs as unknown),
    destinations: (post.post_destinations ?? []).map((d) => d.iata_code),
  };
}

export interface PostUpdatePayload {
  columns: {
    title: string;
    slug: string;
    body_markdown: string;
    meta_description: string | null;
    hero_image_url: string | null;
    og_image_url: string | null;
    tags: string[];
    faqs: Json;
  };
  destinations: string[];
}

export function formValuesToUpdate(v: PostFormValues): PostUpdatePayload {
  return {
    columns: {
      title: v.title.trim(),
      slug: v.slug.trim(),
      body_markdown: v.body_markdown,
      meta_description: v.meta_description?.trim() ? v.meta_description : null,
      hero_image_url: v.hero_image_url?.trim() ? v.hero_image_url : null,
      og_image_url: v.og_image_url?.trim() ? v.og_image_url : null,
      tags: v.tags,
      faqs: v.faqs as unknown as Json,
    },
    destinations: v.destinations,
  };
}
