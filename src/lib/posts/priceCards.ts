import type { DestinationCard } from "@/lib/posts/buildDestinationCards";

export interface DestinationMinPrice {
  destination_iata: string;
  city: string | null;
  min_price: number;
}

export interface PricedDestinationCard extends DestinationCard {
  /** Lowest one-way fare from a North America origin, or null when unknown/stale. */
  fromPrice: number | null;
}

/**
 * Attach prices to destination cards and order the trove row.
 *
 * Price resolution is city-level first (Paris card anchored to ORY inherits
 * CDG's fare), IATA as fallback. Ordering: priced cards by ascending price,
 * then unpriced cards newest-flagship-first (the pre-price interim order).
 * With no price data at all, the original card order is preserved.
 */
export function priceAndOrderCards(
  cards: DestinationCard[],
  prices: DestinationMinPrice[] | null | undefined,
): PricedDestinationCard[] {
  const cityMin = new Map<string, number>();
  const iataMin = new Map<string, number>();

  for (const p of prices ?? []) {
    const price = Math.round(p.min_price);
    if (!Number.isFinite(price) || price <= 0) continue;
    if (p.city) {
      const cur = cityMin.get(p.city);
      if (cur === undefined || price < cur) cityMin.set(p.city, price);
    }
    const curIata = iataMin.get(p.destination_iata);
    if (curIata === undefined || price < curIata) iataMin.set(p.destination_iata, price);
  }

  const priced: PricedDestinationCard[] = cards.map((card) => ({
    ...card,
    fromPrice:
      (card.city ? cityMin.get(card.city) : undefined) ??
      iataMin.get(card.iata) ??
      null,
  }));

  return priced.sort((a, b) => {
    if (a.fromPrice !== null && b.fromPrice !== null) return a.fromPrice - b.fromPrice;
    if (a.fromPrice !== null) return -1;
    if (b.fromPrice !== null) return 1;
    return b.published_at.localeCompare(a.published_at);
  });
}
