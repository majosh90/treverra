import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import { cn } from "@/lib/utils";
import { FlightCTA } from "./FlightCTA";

export type MarkdownRendererProps = {
  source: string;
  className?: string;
  components?: Components;
};

/**
 * Renders Markdown with raw HTML enabled (rehype-raw) so admin-authored
 * shortcodes like <FlightCTA /> resolve to React components.
 *
 * Trust model: post bodies are admin-only authored (RLS-gated). If user-
 * generated content enters scope, add rehype-sanitize.
 *
 * Note on shortcodes: rehype-raw lowercases tag names (hast). The components
 * map key for <FlightCTA /> must therefore be `flightcta`.
 */
export function MarkdownRenderer({ source, className, components }: MarkdownRendererProps) {
  const merged: Components = {
    flightcta: FlightCTA as unknown as Components["div"],
    ...components,
  };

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
