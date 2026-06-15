import { useState } from "react";
import { Link } from "react-router-dom";
import { AspectRatio } from "@/components/ui/aspect-ratio";
import { ImageOff, Heart } from "lucide-react";
import type { PricedDestinationCard } from "@/lib/posts/priceCards";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { isAccountsEnabled } from "@/lib/featureFlags";
import { cn } from "@/lib/utils";

export function DestinationTile({ card }: { card: PricedDestinationCard }) {
  const place = card.city ?? card.iata;
  const { user } = useAuth();
  const { toast } = useToast();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const canFavorite = Boolean(card.city && card.country);

  const onFavorite = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!canFavorite || busy) return;
    if (!user) {
      toast({ title: "Sign in to save", description: "Create a free account to build your wishlist." });
      return;
    }
    setBusy(true);
    const { error } = await supabase.from("user_destination_interests").upsert(
      {
        user_id: user.id,
        scope: "city",
        value: `${card.city}, ${card.country}`,
        country: card.country,
        city: card.city,
        metro_code: null,
        months: [],
      },
      { onConflict: "user_id,scope,value" },
    );
    setBusy(false);
    if (error) {
      toast({ variant: "destructive", title: "Couldn't save", description: error.message });
      return;
    }
    setSaved(true);
    toast({ title: "Added to your wishlist", description: `${card.city} is on the list.` });
  };

  return (
    <Link
      to={`/blog/${card.slug}`}
      className="group block w-56 shrink-0 snap-start rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:w-64"
      aria-label={`${place} — ${card.title}`}
    >
      <div className="overflow-hidden rounded-lg border border-border bg-card transition-shadow group-hover:shadow-md">
        <div className="relative">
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
          {canFavorite && isAccountsEnabled() && (
            <button
              type="button"
              onClick={onFavorite}
              aria-label={saved ? `${place} saved to wishlist` : `Add ${place} to wishlist`}
              aria-pressed={saved}
              disabled={busy}
              className="absolute right-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-background/85 text-foreground shadow-sm backdrop-blur transition-colors hover:bg-background"
            >
              <Heart className={cn("h-4 w-4", saved && "fill-primary text-primary")} />
            </button>
          )}
        </div>
        <div className="space-y-1 p-4">
          <p className="font-medium leading-tight text-foreground">
            {place}
            {card.country && (
              <span className="ml-1.5 text-sm font-normal text-muted-foreground">{card.country}</span>
            )}
          </p>
          {card.fromPrice !== null && (
            <p className="text-sm">
              <span className="font-medium text-primary">from ${card.fromPrice}</span>{" "}
              <span className="text-xs text-muted-foreground">one-way from North America</span>
            </p>
          )}
          <p className="line-clamp-2 text-sm text-muted-foreground group-hover:text-foreground">{card.title}</p>
        </div>
      </div>
    </Link>
  );
}
