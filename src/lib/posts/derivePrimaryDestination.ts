/**
 * Picks the primary destination for a post: the first by alphabetical IATA code.
 * Used by the admin posts list and (planned) Phase C search-result integration.
 */
export interface PostDestinationRow {
  iata_code: string;
  airports: { city: string | null; country: string | null } | null;
}

export interface PrimaryDestination {
  iata: string;
  city: string | null;
  country: string | null;
}

export function derivePrimaryDestination(
  rows: PostDestinationRow[] | null | undefined,
): PrimaryDestination | null {
  if (!rows || rows.length === 0) return null;
  const sorted = [...rows].sort((a, b) => a.iata_code.localeCompare(b.iata_code));
  const first = sorted[0];
  return {
    iata: first.iata_code,
    city: first.airports?.city ?? null,
    country: first.airports?.country ?? null,
  };
}

export function formatPrimaryDestination(d: PrimaryDestination | null): string {
  if (!d) return "—";
  return d.city ? `${d.city} (${d.iata})` : d.iata;
}
