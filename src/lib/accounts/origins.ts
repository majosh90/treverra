import { supabase } from "@/integrations/supabase/client";

export interface PreferredOrigin {
  id: string;
  city: string;
  country: string;
  metro_code: string | null;
  sort_order: number;
}

export const MAX_ORIGINS = 3;

export async function loadPreferredOrigins(userId: string): Promise<PreferredOrigin[]> {
  const { data } = await supabase
    .from("user_preferred_origins")
    .select("id, city, country, metro_code, sort_order")
    .eq("user_id", userId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  return (data ?? []) as PreferredOrigin[];
}

/** Resolve a preferred origin city to a gateway-search origin filter.
 *  Metro cities -> city tier (metro_code); single-airport cities -> airport tier (looked-up IATA). */
export async function resolveOriginFilter(
  o: { city: string; country: string; metro_code: string | null },
): Promise<{ tier: string; value: string; label: string } | null> {
  if (o.metro_code) return { tier: "city", value: o.metro_code, label: o.city };
  const { data } = await supabase
    .from("airports")
    .select("iata_code")
    .eq("city", o.city)
    .eq("country", o.country)
    .limit(1)
    .maybeSingle();
  if (data?.iata_code) return { tier: "airport", value: data.iata_code, label: o.city };
  return null;
}

/** Keep profiles.home_* mirrored to the primary (first) origin. */
export async function syncPrimaryOrigin(userId: string, primary: PreferredOrigin | null) {
  await supabase
    .from("profiles")
    .update({
      home_city: primary?.city ?? null,
      home_country: primary?.country ?? null,
      home_metro_code: primary?.metro_code ?? null,
    })
    .eq("id", userId);
}
