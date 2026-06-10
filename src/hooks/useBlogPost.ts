import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface BlogPostFAQ {
  question: string;
  answer: string;
}

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  body_markdown: string;
  hero_image_url: string | null;
  hero_image_alt: string | null;
  meta_description: string | null;
  og_image_url: string | null;
  tags: string[];
  faqs: BlogPostFAQ[];
  published_at: string;
  updated_at: string;
  post_destinations:
    | { iata_code: string; airports: { city: string | null; country: string | null } | null }[]
    | null;
}

function normalizeFaqs(raw: unknown): BlogPostFAQ[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (x): x is { question: unknown; answer: unknown } =>
        typeof x === "object" && x !== null && "question" in x && "answer" in x,
    )
    .map((x) => ({
      question: typeof x.question === "string" ? x.question : "",
      answer: typeof x.answer === "string" ? x.answer : "",
    }))
    .filter((f) => f.question.trim() && f.answer.trim());
}

export function useBlogPost(slug: string | undefined) {
  return useQuery({
    queryKey: ["blog", "post", slug ?? ""],
    enabled: Boolean(slug),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    queryFn: async (): Promise<BlogPost | null> => {
      const { data, error } = await supabase
        .from("posts")
        .select(
          "id, slug, title, body_markdown, hero_image_url, hero_image_alt, meta_description, og_image_url, tags, faqs, published_at, updated_at, post_destinations(iata_code, airports(city, country))",
        )
        .eq("slug", slug!)
        .order("created_at", { foreignTable: "post_destinations", ascending: true })
        .not("published_at", "is", null)
        .lte("published_at", new Date().toISOString())
        .maybeSingle();

      if (error) throw error;
      if (!data) return null;
      return {
        ...data,
        tags: Array.isArray(data.tags) ? (data.tags as string[]) : [],
        faqs: normalizeFaqs(data.faqs),
      } as BlogPost;
    },
  });
}
