import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import { cn } from "@/lib/utils";
import { FlightCTA } from "./FlightCTA";
import { Figure } from "./Figure";

export type MarkdownRendererProps = {
  source: string;
  className?: string;
  components?: Components;
};

/**
 * Default shortcode components, available everywhere MarkdownRenderer is used
 * (public blog + admin preview) without per-call injection.
 *
 * `flightcta` is intentionally NOT in here — it needs the post's primary
 * destination, so BlogPost.tsx injects it per-call via the `components` prop.
 * Per-call entries override defaults (see merge order below).
 *
 * rehype-raw lowercases hast tag names, so <Figure> maps to key `figure`.
 */
const defaultComponents: Components = {
  figure: Figure,
};

/**
 * Renders Markdown with raw HTML enabled (rehype-raw) so admin-authored
 * shortcodes like <FlightCTA> and <Figure> resolve to React components.
 *
 * Trust model: post bodies are admin-only authored (RLS-gated). If user-
 * generated content enters scope, add rehype-sanitize.
 */
export function MarkdownRenderer({ source, className, components }: MarkdownRendererProps) {
  // `flightcta` is a custom shortcode tag (not a known HTML element), so the
  // Components type doesn't list it — cast the merged map. `figure` is a real
  // HTML tag and types cleanly through defaultComponents.
  const merged = {
    ...defaultComponents,
    flightcta: FlightCTA,
    ...(components ?? {}),
  } as Components;

  return (
    <div
      className={cn(
        "prose prose-neutral max-w-none dark:prose-invert",
        "prose-headings:font-semibold prose-a:text-primary",
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw]}
        components={merged}
      >
        {source}
      </ReactMarkdown>
    </div>
  );
}

export default MarkdownRenderer;
