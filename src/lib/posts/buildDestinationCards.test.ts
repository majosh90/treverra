import { describe, expect, it } from "vitest";
import { buildDestinationCards } from "./buildDestinationCards";
import type { FlagshipCandidateRow } from "./buildDestinationCards";

function row(
  slug: string,
  tags: string[],
  published_at: string,
  iata: string,
  city: string | null,
  country = "X",
): FlagshipCandidateRow {
  return {
    slug,
    title: slug,
    hero_image_url: null,
    tags,
    published_at,
    post_destinations: [{ iata_code: iata, airports: { city, country } }],
  };
}

describe("buildDestinationCards", () => {
  it("picks the earliest itinerary over later itineraries and satellites", () => {
    const cards = buildDestinationCards([
      row("3-days-lisbon", ["gateway", "itinerary"], "2026-01-01", "LIS", "Lisbon"),
      row("5-days-algarve", ["gateway", "itinerary"], "2026-02-01", "LIS", "Lisbon"),
      row("weekend-evora", ["gateway", "satellite"], "2026-03-01", "LIS", "Lisbon"),
    ]);
    expect(cards).toHaveLength(1);
    expect(cards[0].slug).toBe("3-days-lisbon");
  });

  it("falls back to listicle when no itinerary exists", () => {
    const cards = buildDestinationCards([
      row("pools-comparison", ["gateway", "value-prop"], "2026-01-01", "KEF", "Reykjavik"),
      row("10-things-reykjavik", ["gateway", "listicle"], "2026-02-01", "KEF", "Reykjavik"),
    ]);
    expect(cards[0].slug).toBe("10-things-reykjavik");
  });

  it("lets the featured-destination-card tag override the heuristic", () => {
    const cards = buildDestinationCards([
      row("3-days-lisbon", ["itinerary"], "2026-01-01", "LIS", "Lisbon"),
      row("weekend-evora", ["satellite", "featured-destination-card"], "2026-03-01", "LIS", "Lisbon"),
    ]);
    expect(cards[0].slug).toBe("weekend-evora");
  });

  it("merges multi-airport cities into one card (Paris via ORY + CDG)", () => {
    const cards = buildDestinationCards([
      row("3-days-paris-orly", ["itinerary"], "2026-01-01", "ORY", "Paris"),
      row("orly-vs-cdg", ["value-prop"], "2026-02-01", "CDG", "Paris"),
    ]);
    expect(cards).toHaveLength(1);
    expect(cards[0].slug).toBe("3-days-paris-orly");
    expect(cards[0].iata).toBe("ORY");
  });

  it("groups by IATA when city is null", () => {
    const cards = buildDestinationCards([
      row("post-a", ["itinerary"], "2026-01-01", "AAA", null),
      row("post-b", ["itinerary"], "2026-01-02", "BBB", null),
    ]);
    expect(cards).toHaveLength(2);
  });

  it("orders destinations newest-flagship-first and skips rows without destinations", () => {
    const cards = buildDestinationCards([
      row("old-porto", ["itinerary"], "2026-01-01", "OPO", "Porto"),
      row("new-brussels", ["itinerary"], "2026-05-01", "BRU", "Brussels"),
      { ...row("orphan", ["itinerary"], "2026-06-01", "ZZZ", "Z"), post_destinations: [] },
    ]);
    expect(cards.map((c) => c.iata)).toEqual(["BRU", "OPO"]);
  });
});
