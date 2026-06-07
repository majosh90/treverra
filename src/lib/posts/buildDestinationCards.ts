import { derivePrimaryDestination } from "@/lib/posts/derivePrimaryDestination";
import type { PostDestinationRow } from "@/lib/posts/derivePrimaryDestination";

export interface DestinationCard {
  iata: string;
  city: string | null;
  country: string | null;
  slug: string;
  title: string;
  hero_image_url: string | null;
  published_at: string;
}

export interface FlagshipCandidateRow {
  slug: string;
  title: string;
  hero_image_url: string | null;
  tags: string[] | null;
  published_at: string;
  post_destinations: PostDestinationRow[] | null;
}

/**
 * Flagship rank: lower wins.
 * `featured-destination-card` is a manual override the admin can set via tags;
 * otherwise the earliest-published itinerary (the destination primer), then a
 * listicle, then anything.
 */
function flagshipRank(tags: string[] | null): number {
  if (tags?.includes("featured-destination-card")) return 0;
  if (tags?.includes("itinerary")) return 1;
  if (tags?.includes("listicle")) return 2;
  return 3;
}

/**
 * One card per destination: every published post is grouped by its primary
 * destination, and the best flagship candidate represents that destination.
 * Grouping is by CITY (IATA fallback) so multi-airport cities — Paris via
 * ORY and CDG — produce a single card. Destinations are ordered
 * newest-flagship-first so fresh coverage leads.
 *
 * `rows` must arrive earliest-published-first so that, on equal rank, the
 * earlier post (the original primer) wins.
 */
export function buildDestinationCards(rows: FlagshipCandidateRow[]): DestinationCard[] {
  const byDestination = new Map<string, { row: FlagshipCandidateRow; rank: number }>();

  for (const row of rows) {
    const primary = derivePrimaryDestination(row.post_destinations);
    if (!primary) continue;

    const groupKey = primary.city ?? primary.iata;
    const rank = flagshipRank(row.tags);
    const current = byDestination.get(groupKey);
    if (!current || rank < current.rank) {
      byDestination.set(groupKey, { row, rank });
    }
  }

  const cards: DestinationCard[] = [];
  for (const { row } of byDestination.values()) {
    const primary = derivePrimaryDestination(row.post_destinations);
    if (!primary) continue;
    cards.push({
      iata: primary.iata,
      city: primary.city,
      country: primary.country,
      slug: row.slug,
      title: row.title,
      hero_image_url: row.hero_image_url,
      published_at: row.published_at,
    });
  }

  cards.sort((a, b) => b.published_at.localeCompare(a.published_at));
  return cards;
}
