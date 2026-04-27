import type { FlightResult } from "@/components/FlightResultCard";

export type PriceTier = "low" | "mid" | "high";

/**
 * Display price mirrors the list:
 * - When home_airport is set, total_price (leg1 + leg2) wins.
 * - Otherwise, the raw leg-2 price.
 */
export function getDisplayPrice(f: FlightResult): number {
  return f.total_price ?? f.price;
}

interface TierLookup {
  tierFor: (f: FlightResult) => PriceTier;
}

/**
 * Index-based thirds over the rendered set. Ties at boundaries fall into the
 * lower tier (stable by sorted index, not by raw value).
 *
 * Edge cases:
 *   n === 0 → always "low"
 *   n <= 2  → all "low" (no meaningful tiering)
 */
export function computePriceTiers(results: FlightResult[]): TierLookup {
  if (results.length === 0) {
    return { tierFor: () => "low" };
  }
  if (results.length <= 2) {
    return { tierFor: () => "low" };
  }

  const sorted = [...results].sort(
    (a, b) => getDisplayPrice(a) - getDisplayPrice(b),
  );
  const n = sorted.length;
  const lowEnd = Math.floor(n / 3); // exclusive
  const midEnd = Math.floor((2 * n) / 3); // exclusive

  const tierByIata = new Map<string, PriceTier>();
  sorted.forEach((f, i) => {
    const tier: PriceTier = i < lowEnd ? "low" : i < midEnd ? "mid" : "high";
    tierByIata.set(f.origin_iata, tier);
  });

  return {
    tierFor: (f) => tierByIata.get(f.origin_iata) ?? "low",
  };
}
