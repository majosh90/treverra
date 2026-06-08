import { useMemo } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { DestinationTile } from "@/components/home/DestinationTile";
import { useDestinationCards } from "@/hooks/useDestinationCards";
import { useHomepagePrices } from "@/hooks/useHomepagePrices";
import { priceAndOrderCards } from "@/lib/posts/priceCards";

export function FromTheTrove() {
  const { data: cards, isLoading, error } = useDestinationCards();
  const { data: prices, isLoading: pricesLoading } = useHomepagePrices();

  const pricedCards = useMemo(
    () => (cards ? priceAndOrderCards(cards, prices) : undefined),
    [cards, prices],
  );

  const loading = isLoading || pricesLoading;

  if (error) return null;
  if (!loading && (!pricedCards || pricedCards.length === 0)) return null;

  return (
    <section aria-labelledby="from-the-trove-heading" className="mx-auto w-full max-w-6xl px-4">
      <h2 id="from-the-trove-heading" className="text-2xl font-medium text-foreground">
        From the trove
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Destinations our guides can get you into — and around.
      </p>
      <div
        className="-mx-4 mt-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2"
        role="list"
      >
        {loading
          ? Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="w-56 shrink-0 sm:w-64">
                <Skeleton className="aspect-[4/3] w-full rounded-lg" />
                <Skeleton className="mt-3 h-4 w-2/3" />
                <Skeleton className="mt-2 h-3 w-full" />
              </div>
            ))
          : pricedCards?.map((card) => (
              <div key={card.iata} role="listitem">
                <DestinationTile card={card} />
              </div>
            ))}
      </div>
    </section>
  );
}
