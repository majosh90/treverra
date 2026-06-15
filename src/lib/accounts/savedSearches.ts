import { supabase } from "@/integrations/supabase/client";
import type { SearchParams } from "@/components/SearchForm";
import { originOf } from "@/lib/analytics";

const ANON_KEY = "treverra:saved_searches";

export interface SavedSearchInput {
  label: string;
  origin_tier: string | null;
  origin_value: string | null;
  destination_iata: string;
  date_start: string | null;
  date_end: string | null;
  date_mode: string | null;
  target_date: string | null;
  flex_days: number | null;
  trip_type: string;
}

export function paramsToSavedSearch(params: SearchParams): SavedSearchInput {
  const { tier, value } = originOf(params);
  return {
    label: `${params.destination.city} (${params.destination.iata_code})`,
    origin_tier: tier,
    origin_value: value,
    destination_iata: params.destination.iata_code,
    date_start: params.date_start ?? null,
    date_end: params.date_end ?? null,
    date_mode: params.date_mode ?? null,
    target_date: params.target_date ?? null,
    flex_days: params.flexibility ?? null,
    trip_type: params.trip_type,
  };
}

export async function saveSearchForUser(userId: string, input: SavedSearchInput) {
  return supabase.from("saved_searches").insert({ user_id: userId, ...input });
}

// --- anonymous (pre-sign-in) storage ---
export function loadAnonSavedSearches(): SavedSearchInput[] {
  try {
    const raw = localStorage.getItem(ANON_KEY);
    return raw ? (JSON.parse(raw) as SavedSearchInput[]) : [];
  } catch {
    return [];
  }
}

export function addAnonSavedSearch(input: SavedSearchInput) {
  try {
    const list = loadAnonSavedSearches();
    list.push(input);
    localStorage.setItem(ANON_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

/** Move any anonymously-saved searches into the account, then clear local. Idempotent. */
export async function migrateAnonSavedSearches(userId: string): Promise<number> {
  const list = loadAnonSavedSearches();
  if (list.length === 0) return 0;
  const { error } = await supabase
    .from("saved_searches")
    .insert(list.map((s) => ({ user_id: userId, ...s })));
  if (!error) {
    try {
      localStorage.removeItem(ANON_KEY);
    } catch {
      /* ignore */
    }
    return list.length;
  }
  return 0;
}

// --- Phase C: saved gateways (saved_destinations) + saved routes (saved_searches + gateway_iata) ---
export async function saveGatewayForUser(userId: string, gatewayIata: string) {
  return supabase
    .from("saved_destinations")
    .upsert({ user_id: userId, destination_iata: gatewayIata }, { onConflict: "user_id,destination_iata" });
}

export interface RouteSaveInput {
  label: string;
  origin_tier: string | null;
  origin_value: string | null;
  destination_iata: string;
  gateway_iata: string;
  date_start: string | null;
  date_end: string | null;
  date_mode: string | null;
  target_date: string | null;
  flex_days: number | null;
  trip_type: string;
  last_seen_price: number | null;
}

export async function saveRouteForUser(userId: string, input: RouteSaveInput) {
  return supabase.from("saved_searches").insert({ user_id: userId, ...input });
}
