// Build 3.2 — search-gateways: origin-first two-leg "side quest" search.
// Leg-1 (cached, dated) origin -> gateway, leg-2 (cache-first + live fallback) gateway -> final
// destination, ranked by cheapest TOTAL. The destination-first browse path stays in search-flights;
// the frontend feature flag chooses which to call. See reference/PRD-multi-leg.md.
//
// Two modes off one endpoint (progressive UI):
//   - initial call (no live_gateways): returns cache-priced routes ranked + a needs_live list (cap 12)
//   - follow-up call (live_gateways: [...]): prices those gateways' leg-2 live, returns them to merge
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const VALID_REGIONS = [
  "europe", "north_america", "central_america", "south_america", "africa",
  "middle_east", "south_asia", "east_asia", "southeast_asia", "oceania",
] as const;
type Region = (typeof VALID_REGIONS)[number];
const VALID_FILTER_TIERS = ["region", "country", "city", "airport"] as const;
type FilterTier = (typeof VALID_FILTER_TIERS)[number];

const CACHE_TTL_DAYS = 21;
const STAY_DEFAULT = 3;         // nights in the gateway (v1: clamp 2–7, default 3)
const STAY_MIN = 2;
const STAY_MAX = 7;
const LEG2_FLEX_DAYS = 3;       // one-directional, never before arrival + stay
const LEG2_LIVE_CAP = 12;       // max live leg-2 calls per search
const LEG2_CONCURRENCY = 6;
const LEG2_TIMEOUT_MS = 6000;
const PREMIUM_THRESHOLD_USD = 150; // direct-comparison state 3 (hide above)

interface OriginFilter { tier: FilterTier; value: string; }
interface RequestBody {
  destination: string;
  origin_filter?: OriginFilter;
  origin_region?: string; // legacy convenience -> { tier: "region", value }
  trip_type?: "one_way" | "round_trip";
  date_start?: string;    // leg-1 departure window (YYYY-MM-DD)
  date_end?: string;
  stay_nights?: number;     // nights in the gateway (clamped 2–7, default 3)
  live_gateways?: string[]; // follow-up call: price these gateways' leg-2 live
}

interface Leg1Row {
  gateway_iata: string;
  city: string | null;
  origin_iata: string;
  leg1_price: number;
  leg1_stops: number | null;
  leg1_depart: string; // YYYY-MM-DD
}

// ============================================================ helpers
function isValidIATA(c: string): boolean { return /^[A-Z]{3}$/.test(c); }
function isValidDate(s: string): boolean { return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)); }
function errorResponse(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200,
  });
}
function buildBeginningOfPeriod(dateStart: string): string {
  const d = new Date(dateStart);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}
function addDaysISO(iso: string, days: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const [, y, mo, d] = m;
  const t = Date.UTC(+y, +mo - 1, +d) + days * 86_400_000;
  const dt = new Date(t);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}
// Single-leg Aviasales affiliate URL (DDMM order, per the existing search-flights builder).
function buildDeeplink(origin: string, dest: string, departDate: string, marker: string): string {
  const [, mm, dd] = departDate.split("-");
  return `https://www.aviasales.com/search/${origin}${dd}${mm}${dest}1?marker=${marker}`;
}
async function runWithConcurrency<T, R>(items: T[], limit: number, worker: (i: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) return;
      results[idx] = await worker(items[idx]);
    }
  });
  await Promise.all(runners);
  return results;
}
// Live leg-2 price (Travelpayouts) for gateway -> dest within [dateStart, dateEnd].
async function fetchLiveLeg2(
  gateway: string, dest: string, token: string, dateStart: string, dateEnd: string,
): Promise<{ price: number; depart_date: string; stops: number | null } | null> {
  const params = new URLSearchParams({
    origin: gateway, destination: dest, currency: "usd", limit: "30", sorting: "price", token,
    one_way: "true", period_type: "month", beginning_of_period: buildBeginningOfPeriod(dateStart),
  });
  const url = `https://api.travelpayouts.com/v2/prices/latest?${params.toString()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LEG2_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json?.data || !Array.isArray(json.data) || json.data.length === 0) return null;
    const inWindow = (json.data as Array<Record<string, unknown>>)
      .filter((r) => typeof r.depart_date === "string" && r.depart_date >= dateStart && r.depart_date <= dateEnd)
      .sort((a, b) => (a.value as number) - (b.value as number));
    if (inWindow.length === 0) return null;
    const best = inWindow[0];
    return {
      price: best.value as number,
      depart_date: best.depart_date as string,
      stops: typeof best.number_of_changes === "number" ? (best.number_of_changes as number) : null,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
// Direct-comparison three states off (baseline - total).
function directCompare(total: number, baseline: number | null): { state: string; amount: number | null } {
  if (baseline == null) return { state: "none", amount: null };
  const diff = baseline - total;
  if (diff > 0) return { state: "save", amount: Math.round(diff) };
  const premium = total - baseline;
  if (premium < PREMIUM_THRESHOLD_USD) return { state: "premium", amount: Math.round(premium) };
  return { state: "hide", amount: Math.round(premium) };
}
function clampStay(v: unknown): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(STAY_MAX, Math.max(STAY_MIN, n)) : STAY_DEFAULT;
}

// ============================================================ handler
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return errorResponse("Method not allowed", 405);

  let body: RequestBody;
  try { body = await req.json(); } catch { return errorResponse("Invalid JSON body", 400); }

  const { destination, date_start, date_end, live_gateways } = body;
  if (!destination || !isValidIATA(destination)) {
    return errorResponse("destination is required and must be a 3-letter uppercase IATA code", 400);
  }
  if (date_start !== undefined && !isValidDate(date_start)) return errorResponse("date_start must be YYYY-MM-DD", 400);
  if (date_end !== undefined && !isValidDate(date_end)) return errorResponse("date_end must be YYYY-MM-DD", 400);

  // Normalize origin filter (legacy origin_region -> region tier).
  const originFilter: OriginFilter | undefined =
    body.origin_filter ?? (body.origin_region ? { tier: "region", value: body.origin_region } : undefined);
  if (!originFilter) return errorResponse("origin_filter (or origin_region) is required", 400);
  if (!VALID_FILTER_TIERS.includes(originFilter.tier)) {
    return errorResponse(`origin filter tier must be one of: ${VALID_FILTER_TIERS.join(", ")}`, 400);
  }
  if (typeof originFilter.value !== "string" || originFilter.value.length === 0 || originFilter.value.length > 60) {
    return errorResponse("origin filter value must be a non-empty string", 400);
  }
  if (live_gateways !== undefined &&
     (!Array.isArray(live_gateways) || live_gateways.some((g) => !isValidIATA(g)))) {
    return errorResponse("live_gateways must be an array of IATA codes", 400);
  }

  const token = Deno.env.get("TRAVELPAYOUTS_TOKEN");
  if (!token) return errorResponse("Server misconfiguration: missing API token", 500);
  const marker = Deno.env.get("TRAVELPAYOUTS_MARKER") ?? "";
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // ----- Leg-1 (dated RPC): cheapest origin -> each gateway in the window -----
  const { data: leg1Data, error: leg1Err } = await supabase.rpc("origin_gateway_fares", {
    p_tier: originFilter.tier, p_value: originFilter.value,
    p_date_start: date_start ?? null, p_date_end: date_end ?? null,
  });
  if (leg1Err) { console.error("leg-1 RPC error:", leg1Err); return errorResponse("Leg-1 lookup failed", 500); }
  const leg1Rows = (leg1Data as Leg1Row[]) ?? [];
  if (leg1Rows.length === 0) return jsonResponse({ routes: [], needs_live: [], baseline: null });

  // Baseline = the RPC row where gateway == destination (cheapest origin -> dest direct, in window).
  const baselineRow = leg1Rows.find((r) => r.gateway_iata === destination);
  const baseline: number | null = baselineRow ? Number(baselineRow.leg1_price) : null;

  // Resolve origin continent + gateway continents (for the same-continent exclusion).
  const gatewayCodes = [...new Set(leg1Rows.map((r) => r.gateway_iata))];
  const { data: airportRows } = await supabase
    .from("airports").select("iata_code, region, region_code, country, metro_code").in("iata_code", gatewayCodes);
  const continentOf = new Map<string, string>((airportRows ?? []).map((a) => [a.iata_code, a.region]));

  let originContinent: string | null = null;
  if (originFilter.tier === "region" && VALID_REGIONS.includes(originFilter.value as Region)) {
    originContinent = originFilter.value;
  } else {
    const col = originFilter.tier === "region" ? "region_code"
      : originFilter.tier === "country" ? "country"
      : originFilter.tier === "city" ? "metro_code" : "iata_code";
    const { data: oRow } = await supabase.from("airports").select("region").eq(col, originFilter.value).limit(1).maybeSingle();
    originContinent = oRow?.region ?? null;
  }

  // Surviving gateways: exclude the destination itself + any gateway in the origin's continent.
  const gateways = leg1Rows.filter((r) =>
    r.gateway_iata !== destination &&
    !(originContinent && continentOf.get(r.gateway_iata) === originContinent));

  // leg-2 window per gateway = leg1_depart + STAY .. + STAY + FLEX (one-directional).
  const stayNights = clampStay(body.stay_nights);
  const leg2Window = (leg1Depart: string) => {
    const start = addDaysISO(leg1Depart, stayNights);
    const end = start ? addDaysISO(start, LEG2_FLEX_DAYS) : null;
    return start && end ? { start, end } : null;
  };

  const buildRoute = (
    g: Leg1Row, leg2Price: number, leg2Stops: number | null, leg2Date: string, leg2Source: "cache" | "live",
  ) => {
    const total = Math.round(Number(g.leg1_price) + leg2Price);
    const cmp = directCompare(total, baseline);
    return {
      gateway_iata: g.gateway_iata, gateway_city: g.city,
      leg1_origin: g.origin_iata, leg1_price: Math.round(Number(g.leg1_price)),
      leg1_stops: g.leg1_stops, leg1_depart: g.leg1_depart,
      leg2_price: Math.round(leg2Price), leg2_stops: leg2Stops, leg2_depart: leg2Date, leg2_source: leg2Source,
      total, direct_compare: cmp,
      deeplink_leg1: buildDeeplink(g.origin_iata, g.gateway_iata, g.leg1_depart, marker),
      deeplink_leg2: buildDeeplink(g.gateway_iata, destination, leg2Date, marker),
    };
  };

  // ===== LIVE MODE: price leg-2 live for the requested gateways =====
  if (live_gateways && live_gateways.length > 0) {
    const wanted = new Set(live_gateways);
    const targets = gateways.filter((g) => wanted.has(g.gateway_iata)).slice(0, LEG2_LIVE_CAP);
    const priced = await runWithConcurrency(targets, LEG2_CONCURRENCY, async (g) => {
      const w = leg2Window(g.leg1_depart);
      if (!w) return null;
      const leg2 = await fetchLiveLeg2(g.gateway_iata, destination, token, w.start, w.end);
      if (!leg2) return null;
      const route = buildRoute(g, leg2.price, leg2.stops, leg2.depart_date, "live");
      return route.direct_compare.state === "hide" ? null : route;
    });
    const routes = priced.filter((r): r is NonNullable<typeof r> => r !== null).sort((a, b) => a.total - b.total);
    return jsonResponse({ routes, baseline });
  }

  // ===== CACHED MODE: leg-2 from the destination's cache rows (near the computed date) =====
  const cutoff = new Date(Date.now() - CACHE_TTL_DAYS * 86_400_000).toISOString();
  const { data: destRows } = await supabase
    .from("search_cache").select("results")
    .eq("destination_iata", destination).eq("trip_type", "one_way").gte("updated_at", cutoff);
  // Flatten dest cache -> per-origin (gateway) list of dated fares.
  const leg2ByGateway = new Map<string, Array<{ price: number; depart: string; stops: number | null }>>();
  for (const row of destRows ?? []) {
    for (const r of (row.results as Array<Record<string, unknown>>) ?? []) {
      const o = r.origin_iata as string;
      const p = Number(r.price);
      const dd = r.depart_date as string;
      if (!o || !Number.isFinite(p) || typeof dd !== "string") continue;
      if (!leg2ByGateway.has(o)) leg2ByGateway.set(o, []);
      leg2ByGateway.get(o)!.push({
        price: p, depart: dd,
        stops: typeof r.stops === "number" ? (r.stops as number) : null,
      });
    }
  }

  const cachedRoutes: ReturnType<typeof buildRoute>[] = [];
  const needsLive: Array<Pick<Leg1Row, "gateway_iata" | "city" | "origin_iata" | "leg1_price" | "leg1_stops" | "leg1_depart">> = [];
  for (const g of gateways) {
    const w = leg2Window(g.leg1_depart);
    if (!w) continue;
    const candidates = (leg2ByGateway.get(g.gateway_iata) ?? [])
      .filter((c) => c.depart >= w.start && c.depart <= w.end)
      .sort((a, b) => a.price - b.price);
    if (candidates.length > 0) {
      const c = candidates[0];
      const route = buildRoute(g, c.price, c.stops, c.depart, "cache");
      if (route.direct_compare.state !== "hide") cachedRoutes.push(route);
    } else {
      needsLive.push({
        gateway_iata: g.gateway_iata, city: g.city, origin_iata: g.origin_iata,
        leg1_price: Math.round(Number(g.leg1_price)), leg1_stops: g.leg1_stops, leg1_depart: g.leg1_depart,
      });
    }
  }
  cachedRoutes.sort((a, b) => a.total - b.total);
  needsLive.sort((a, b) => a.leg1_price - b.leg1_price);

  return jsonResponse({
    baseline,
    routes: cachedRoutes,
    needs_live: needsLive.slice(0, LEG2_LIVE_CAP).map((g) => g.gateway_iata),
    needs_live_detail: needsLive.slice(0, LEG2_LIVE_CAP),
  });
});
