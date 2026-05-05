/**
 * Strip Markdown to plaintext and truncate at a word boundary.
 * Best-effort regex approach (not a full parser) — sufficient for card excerpts
 * and SEO meta descriptions.
 */
export function deriveExcerpt(markdown: string | null | undefined, maxLen = 160): string {
  if (!markdown) return "";
  let text = markdown;

  // Fenced code blocks
  text = text.replace(/```[\s\S]*?```/g, " ");
  // Inline code
  text = text.replace(/`[^`]*`/g, " ");
  // Images
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, " ");
  // Links: [text](url) -> text
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  // Headings, blockquotes, list bullets at line starts
  text = text.replace(/^\s{0,3}(#{1,6}\s+|>\s?|[-*+]\s+|\d+\.\s+)/gm, "");
  // Emphasis markers
  text = text.replace(/(\*\*|__|~~|\*|_)/g, "");
  // HTML tags (defensive)
  text = text.replace(/<[^>]+>/g, " ");
  // Collapse whitespace
  text = text.replace(/\s+/g, " ").trim();

  if (text.length <= maxLen) return text;
  const sliced = text.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(" ");
  const cut = lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.trimEnd()}…`;
}
