import { ArrowRight, BookOpen } from "lucide-react";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useAirportCity } from "@/hooks/useAirportCity";
import type { PostLinkData } from "@/hooks/usePostsByDestination";

interface PostLinkProps {
  iata: string;
  originIata: string;
  posts: PostLinkData[];
}

function buildHref(slug: string, originIata: string, iata: string) {
  return `/blog/${slug}?from=${encodeURIComponent(originIata)}&to=${encodeURIComponent(iata)}`;
}

export function PostLink({ iata, originIata, posts }: PostLinkProps) {
  const { data: city } = useAirportCity(iata);
  const label = city ?? iata;

  if (posts.length === 0) return null;

  if (posts.length === 1) {
    const post = posts[0];
    return (
      <a
        href={buildHref(post.slug, originIata, iata)}
        target="_blank"
        rel="noopener noreferrer"
        className="group -mt-2 inline-flex items-center gap-1.5 self-start px-4 py-2 min-h-[44px] text-sm text-muted-foreground hover:text-foreground transition-colors"
      >
        <BookOpen className="h-4 w-4" />
        <span className="underline-offset-4 group-hover:underline">
          Why visit {label}?
        </span>
        <ArrowRight className="h-3.5 w-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
      </a>
    );
  }

  return (
    <Accordion type="single" collapsible className="-mt-2">
      <AccordionItem value="posts" className="border-none">
        <AccordionTrigger className="px-4 py-2 min-h-[44px] text-sm text-muted-foreground hover:text-foreground hover:no-underline">
          <span className="inline-flex items-center gap-1.5">
            <BookOpen className="h-4 w-4" />
            Explore {label} ({posts.length} articles)
          </span>
        </AccordionTrigger>
        <AccordionContent className="px-4 pb-1">
          <ul className="flex flex-col">
            {posts.map((post) => (
              <li key={post.slug}>
                <a
                  href={buildHref(post.slug, originIata, iata)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[44px] items-center px-2 py-2 text-sm text-muted-foreground hover:text-foreground transition-colors underline-offset-4 hover:underline"
                >
                  {post.title}
                </a>
              </li>
            ))}
          </ul>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
