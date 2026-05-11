import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * <Figure> Markdown shortcode.
 *
 * Authored as PAIRED tags only — self-closing <Figure ... /> breaks rehype-raw
 * the same way <FlightCTA /> does (downstream content gets swallowed). The
 * polisher SKILL is responsible for always emitting paired tags.
 *
 * `source` is parsed off the tag and intentionally discarded — reserved for a
 * future polisher phase, must not appear in rendered DOM.
 */
export interface FigureProps {
  src?: string;
  alt?: string;
  caption?: string;
  credit?: string;
  source?: string;
  width?: string; // "normal" | "wide" — anything else falls back to "normal"
  children?: ReactNode;
  node?: unknown; // hast node passed by react-markdown; ignored
}

export function Figure({ src, alt, caption, credit, width }: FigureProps) {
  const [errored, setErrored] = useState(false);

  // Reset onError state when src changes — otherwise admin preview stays stuck
  // on the placeholder after editing a bad URL into a good one.
  useEffect(() => {
    setErrored(false);
  }, [src]);

  // Log a missing-alt warning once per src change (per render is also fine;
  // useEffect keying gives us deterministic "once per distinct image").
  useEffect(() => {
    if (src && (!alt || alt.length === 0)) {
      // eslint-disable-next-line no-console
      console.warn("[Figure] missing alt for src:", src);
    }
  }, [src, alt]);

  const isWide = width === "wide";
  const isPlaceholder = !src || src === "TODO" || errored;

  const hasCaption = Boolean(caption && caption.trim());
  const hasCredit = Boolean(credit && credit.trim());
  const showFigcaption = hasCaption || hasCredit;

  return (
    <figure className="not-prose my-8">
      <div className={cn(isWide && "md:-mx-[10%]")}>
        {isPlaceholder ? (
          <div
            role="img"
            aria-label="Image pending"
            className="flex aspect-[16/9] w-full items-center justify-center rounded-lg border-2 border-dashed border-border bg-muted text-sm text-muted-foreground"
          >
            Image pending
          </div>
        ) : (
          <img
            src={src}
            alt={alt ?? ""}
            loading="lazy"
            onError={() => setErrored(true)}
            className="w-full max-w-full h-auto rounded-lg"
          />
        )}
      </div>

      {showFigcaption && (
        <figcaption
          className={cn(
            "text-sm text-muted-foreground my-3",
            isWide && "md:mx-[8.33%]",
          )}
        >
          {hasCaption && <span>{caption}</span>}
          {hasCaption && hasCredit && <span> — </span>}
          {hasCredit && (
            <span className="text-xs text-muted-foreground/70">{credit}</span>
          )}
        </figcaption>
      )}
    </figure>
  );
}

export default Figure;
