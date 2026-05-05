import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

export type MarkdownRendererProps = {
  source: string;
  className?: string;
};

/**
 * Renders Markdown safely (raw HTML stripped by react-markdown's defaults).
 * Reusable in admin previews and public /blog/[slug] (Phase B).
 */
export function MarkdownRenderer({ source, className }: MarkdownRendererProps) {
  return (
    <div
      className={cn(
        "prose prose-neutral max-w-none dark:prose-invert",
        "prose-headings:font-semibold prose-a:text-primary",
        className,
      )}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{source}</ReactMarkdown>
    </div>
  );
}

export default MarkdownRenderer;
