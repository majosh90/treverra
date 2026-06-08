import { Link } from "react-router-dom";
import { AspectRatio } from "@/components/ui/aspect-ratio";
import { ImageOff } from "lucide-react";
import type { PricedDestinationCard } from "@/lib/posts/priceCards";

export function DestinationTile({ card }: { card: PricedDestinationCard }) {
  const place = card.city ?? card.iata;

  return (
    <Link
      to={`/blog/${card.slug}`}
      className="group block w-56 shrink-0 snap-start rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:w-64"
      aria-label={`${place} — ${card.title}`}
    >
      <div className="overflow-hidden rounded-lg border border-border bg-card transition-shadow group-hover:shadow-md">
        <AspectRatio ratio={4 / 3} className="bg-muted">
          {card.hero_image_url ? (
            <img
              src={card.hero_image_url}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.visibility = "hidden";
              }}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-muted-foreground">
              <ImageOff className="h-8 w-8" aria-hidden />
            </div>
          )}
        </AspectRatio>
        <div className="space-y-1 p-4">
          <p className="font-medium leading-tight text-foreground">
            {place}
            {card.country && (
              <span className="ml-1.5 text-sm font-normal text-muted-foreground">
                {card.country}
              </span>
            )}
          </p>
          {card.fromPrice !== null && (
            <p className="text-sm">
              <span className="font-medium text-primary">from ${card.fromPrice}</span>{" "}
              <span className="text-xs text-muted-foreground">
                one-way from North America
              </span>
            </p>
          )}
          <p className="line-clamp-2 text-sm text-muted-foreground group-hover:text-foreground">
            {card.title}
          </p>
        </div>
      </div>
    </Link>
  );
}
