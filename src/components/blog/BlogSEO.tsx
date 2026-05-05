import { Helmet } from "react-helmet-async";
import { SITE_NAME, SITE_URL, DEFAULT_OG_IMAGE } from "@/lib/seo/constants";
import type { BlogPost } from "@/hooks/useBlogPost";
import { deriveExcerpt } from "@/lib/posts/deriveExcerpt";

/**
 * Defense-in-depth: prevent a literal `</script>` inside JSON-LD from
 * breaking out of the script tag.
 */
function safeJsonLd(obj: unknown): string {
  return JSON.stringify(obj).replace(/<\/(script)/gi, "<\\/$1");
}

export function BlogSEO({ post }: { post: BlogPost }) {
  const canonical = `${SITE_URL}/blog/${post.slug}`;
  const description =
    post.meta_description?.trim() || deriveExcerpt(post.body_markdown);
  const image = post.og_image_url || post.hero_image_url || DEFAULT_OG_IMAGE;
  const title = `${post.title} — ${SITE_NAME}`;

  const article: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description,
    author: { "@type": "Organization", name: SITE_NAME },
    publisher: { "@type": "Organization", name: SITE_NAME },
    datePublished: post.published_at,
    dateModified: post.updated_at,
    mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
  };
  if (image) article.image = image;

  const faqSchema =
    post.faqs.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: post.faqs.map((f) => ({
            "@type": "Question",
            name: f.question,
            acceptedAnswer: { "@type": "Answer", text: f.answer },
          })),
        }
      : null;

  return (
    <Helmet>
      <title>{title}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={canonical} />
      <meta property="og:title" content={post.title} />
      <meta property="og:description" content={description} />
      <meta property="og:type" content="article" />
      <meta property="og:url" content={canonical} />
      {image && <meta property="og:image" content={image} />}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={post.title} />
      <meta name="twitter:description" content={description} />
      {image && <meta name="twitter:image" content={image} />}
      <script type="application/ld+json">{safeJsonLd(article)}</script>
      {faqSchema && (
        <script type="application/ld+json">{safeJsonLd(faqSchema)}</script>
      )}
    </Helmet>
  );
}

export default BlogSEO;
