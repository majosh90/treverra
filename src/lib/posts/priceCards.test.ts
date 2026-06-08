import { describe, expect, it } from "vitest";
import { priceAndOrderCards } from "./priceCards";
import type { DestinationMinPrice } from "./priceCards";
import type { DestinationCard } from "./buildDestinationCards";

function card(iata: string, city: string | null, published_at: string): DestinationCard {
  return {
    iata,
    city,
    country: "X",
    slug: `post-${iata.toLowerCase()}`,
    title: `Post ${iata}`,
    hero_image_url: null,
    published_at,
  };
}

const price = (destination_iata: string, city: string | null, min_price: number): DestinationMinPrice => ({
  destination_iata,
  city,
  min_price,
});

describe("priceAndOrderCards", () => {
  it("orders priced cards ascending, unpriced after (newest first)", () => {
    const out = priceAndOrderCards(
      [
        card("KEF", "Reykjavik", "2026-01-01"),
        card("BRU", "Brussels", "2026-05-01"),
        card("AAA", "Nowhere", "2026-03-01"),
        card("BBB", "Elsewhere", "2026-04-01"),
      ],
      [price("KEF", "Reykjavik", 399), price("BRU", "Brussels", 256)],
    );
    expect(out.map((c) => c.iata)).toEqual(["BRU", "KEF", "BBB", "AAA"]);
    expect(out[0].fromPrice).toBe(256);
    expect(out[2].fromPrice).toBeNull();
  });

  it("resolves multi-airport cities at city level (ORY card inherits CDG price)", () => {
    const out = priceAndOrderCards(
      [card("ORY", "Paris", "2026-02-01")],
      [price("CDG", "Paris", 233)],
    );
    expect(out[0].fromPrice).toBe(233);
  });

  it("takes the city minimum across airports", () => {
    const out = priceAndOrderCards(
      [card("ORY", "Paris", "2026-02-01")],
      [price("CDG", "Paris", 233), price("ORY", "Paris", 310)],
    );
    expect(out[0].fromPrice).toBe(233);
  });

  it("falls back to IATA match when card city is null", () => {
    const out = priceAndOrderCards(
      [card("XXX", null, "2026-02-01")],
      [price("XXX", null, 150)],
    );
    expect(out[0].fromPrice).toBe(150);
  });

  it("ignores non-positive prices and rounds the rest", () => {
    const out = priceAndOrderCards(
      [card("AAA", "A-Town", "2026-02-01"), card("BBB", "B-Town", "2026-03-01")],
      [price("AAA", "A-Town", 0), price("BBB", "B-Town", 255.6)],
    );
    expect(out[0].fromPrice).toBe(256);
    expect(out[1].fromPrice).toBeNull();
  });

  it("preserves original order when there is no price data", () => {
    const out = priceAndOrderCards(
      [card("BRU", "Brussels", "2026-05-01"), card("OPO", "Porto", "2026-01-01")],
      null,
    );
    expect(out.map((c) => c.iata)).toEqual(["BRU", "OPO"]);
  });
});
