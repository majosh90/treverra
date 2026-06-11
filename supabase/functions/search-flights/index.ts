import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const VALID_REGIONS = [
  "europe",
  "north_america",
  "central_america",
  "south_america",
  "africa",
  "middle_east",
  "south_asia",
  "east_asia",
  "southeast_asia",
  "oceania",
] as const;

type Region = (typeof VALID_REGIONS)[number];

// Unified origin filter (Build 3.1 Stage 3). Filter-only tiers now: region, country.
// city/airport (comparison-firing) are reserved for Phase 2 (3.3) — adding them there
// is a value-only change, no new EF contract. Legacy `origin_region` is still accepted
// and normalized to { tier: "region", value }.
const VALID_FILTER_TIERS = ["region", "country"] as const;
type FilterTier = (typeof VALID_FILTER_TIERS)[number];
interface OriginFilter {
  tier: FilterTier;
  value: string;
}

const VALID_TRIP_TYPES = ["one_way", "round_trip"] as const;
type TripType = (typeof VALID_TRIP_TYPES)[number];

// Tier-1 US origins for SerpApi fan-out
const TIER1_US_ORIGINS = [
  "JFK", "LAX", "SFO", "ORD", "MIA",
  "ATL", "BOS", "IAD", "SEA", "DFW",
];

const SERPAPI_TIMEOUT_MS = 8000;
const LEG1_TOP_N = 10;
const LEG1_CONCURRENCY = 5;
const LEG1_TIMEOUT_MS = 6000;
const CACHE_TTL_DAYS = 21;

interface RequestBody {
  destination: string;
  trip_type?: TripType;
  date_start?: string;
  date_end?: string;
  origin_region?: Region;
  origin_filter?: OriginFilter;
  home_airport?: string;
}

interface NormalizedResult {
  origin_iata: string;
  destination_iata: string;
  price: number;
  depart_date: string;
  return_date: string | null;
  airline: string | null;
  stops: number | null;
  duration_minutes: number | null;
  distance_km: number;
  source: "travelpayouts" | "serpapi" | "kiwi";
}

interface TravelpayoutsResult {
  origin: string;
  destination: string;
  depart_date: string;
  return_date: string;
  number_of_changes: number;
  value: number;
  distance: number;
  duration: number;
  gate?: string;
}

interface Airport {
  iata_code: string;
  name: string;
  city: string;
  country: string;
  region: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

// ============================================================
// Helpers
// ============================================================

function buildDeeplink(
  origin: string,
  destination: string,
  departDate: string,
  returnDate: string | null,
  marker: string,
  tripType: TripType
): string {
  const formatDate = (d: string) => {
    const [, mm, dd] = d.split("-");
    return `${dd}${mm}`;
  };
  const path =
    tripType === "one_way" || !returnDate
      ? `/search/${origin}${formatDate(departDate)}${destination}1`
      : `/search/${origin}${formatDate(departDate)}${destination}${formatDate(returnDate)}1`;
  return `https://www.aviasales.com${path}?marker=${marker}`;
}

// Timezone-safe +N day arithmetic on YYYY-MM-DD calendar dates.
function addDaysISO(iso: string, days: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const [, y, mo, d] = m;
  const t = Date.UTC(+y, +mo - 1, +d) + days * 86_400_000;
  const dt = new Date(t);
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

// Aviasales multi-city affiliate URL for two-leg (home → gateway → final dest).
// Bracketed segment keys are pre-encoded (%5B / %5D) since URLSearchParams would
// not preserve the segments[N][field] shape cleanly.
function buildMultiCityDeeplink(
  home: string,
  gateway: string,
  finalDest: string,
  leg1Date: string,
  leg2Date: string,
  marker: string
): string {
  const enc = encodeURIComponent;
  const seg = (i: number, o: string, d: string, date: string) =>
    `segments%5B${i}%5D%5Borigin_iata%5D=${enc(o)}` +
    `&segments%5B${i}%5D%5Bdestination_iata%5D=${enc(d)}` +
    `&segments%5B${i}%5D%5Bdepart_date%5D=${enc(date)}`;
  return (
    "https://aviasales.com/?" +
    seg(0, home, gateway, leg1Date) +
    "&" +
    seg(1, gateway, finalDest, leg2Date) +
    `&adults=1&marker=${enc(marker)}`
  );
}

function isValidIATA(code: string): boolean {
  return /^[A-Z]{3}$/.test(code);
}

function isValidDate(str: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(str) && !isNaN(Date.parse(str));
}

function errorResponse(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function buildBeginningOfPeriod(dateStart: string): string {
  const d = new Date(dateStart);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

// Maps an origin filter to its cache-key / region_filter token.
// region tier -> the bare region value (PRESERVES existing cache keys, e.g. "north_america");
// country tier -> "country_<value>" (distinct keyspace, no collision with region keys).
function originFilterToken(filter: OriginFilter | undefined): string | undefined {
  if (!filter) return undefined;
  return filter.tier === "region" ? filter.value : `${filter.tier}_${filter.value}`;
}

// Legacy `origin_region` normalizes to a region-tier filter; explicit origin_filter wins.
function normalizeOriginFilter(
  originFilter: OriginFilter | undefined,
  originRegion: string | undefined
): OriginFilter | undefined {
  if (originFilter) return originFilter;
  if (originRegion) return { tier: "region", value: originRegion };
  return undefined;
}

function computeCacheKey(
  destination: string,
  filterToken: string | undefined,
  tripType: TripType,
  dateStart: string | undefined,
  dateEnd: string | undefined
): string {
  const regionPart = filterToken ?? "all";
  let datePart: string;
  if (dateStart && dateEnd) {
    datePart = `range_${dateStart}_${dateEnd}`;
  } else if (dateStart) {
    datePart = `flex_${buildBeginningOfPeriod(dateStart)}_30d`;
  } else {
    datePart = "any";
  }
  return `${destination}|${regionPart}|${datePart}|${tripType}`;
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const runners = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (true) {
        const idx = cursor++;
        if (idx >= items.length) return;
        results[idx] = await worker(items[idx]);
      }
    }
  );
  await Promise.all(runners);
  return results;
}

// ============================================================
// Travelpayouts
// ============================================================

async function fetchTravelpayouts(
  destination: string,
  tripType: TripType,
  dateStart: string | undefined,
  token: string
): Promise<NormalizedResult[]> {
  const params = new URLSearchParams({
    destination,
    currency: "usd",
    limit: "100",
    sorting: "price",
    token,
  });
  if (tripType === "one_way") params.set("one_way", "true");
  if (dateStart) {
    params.set("period_type", "month");
    params.set("beginning_of_period", buildBeginningOfPeriod(dateStart));
  }

  const url = `https://api.travelpayouts.com/v2/prices/latest?${params.toString()}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      console.error("Travelpayouts non-OK:", response.status);
      return [];
    }
    const json = await response.json();
    if (!json?.data || !Array.isArray(json.data)) return [];
    return (json.data as TravelpayoutsResult[]).map((r) => ({
      origin_iata: r.origin,
      destination_iata: r.destination,
      price: r.value,
      depart_date: r.depart_date,
      return_date: r.return_date || null,
      airline: r.gate || null,
      stops: r.number_of_changes,
      duration_minutes: r.duration,
      distance_km: r.distance,
      source: "travelpayouts" as const,
    }));
  } catch (err) {
    console.error("Travelpayouts fetch error:", err);
    return [];
  }
}

async function fetchPriceForOriginDest(
  origin: string,
  destination: string,
  tripType: TripType,
  token: string,
  dateStart: string | undefined,
  dateEnd: string | undefined
): Promise<TravelpayoutsResult | null> {
  const params = new URLSearchParams({
    origin,
    destination,
    currency: "usd",
    limit: "1",
    sorting: "price",
    token,
  });
  if (tripType === "one_way") params.set("one_way", "true");
  if (dateStart) {
    params.set("period_type", "month");
    params.set("beginning_of_period", buildBeginningOfPeriod(dateStart));
  }

  const url = `https://api.travelpayouts.com/v2/prices/latest?${params.toString()}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), LEG1_TIMEOUT_MS);

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return null;
    const json = await response.json();
    if (!json?.data || !Array.isArray(json.data) || json.data.length === 0) {
      return null;
    }
    let candidates = json.data as TravelpayoutsResult[];
    if (dateStart || dateEnd) {
      candidates = candidates.filter((r) => {
        if (dateStart && r.depart_date < dateStart) return false;
        if (dateEnd && r.depart_date > dateEnd) return false;
        return true;
      });
    }
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.value - b.value);
    return candidates[0];
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

// ============================================================
// SerpApi (Google Flights)
// ============================================================

async function fetchSerpApiSingle(
  origin: string,
  destination: string,
  tripType: TripType,
  dateStart: string | undefined,
  dateEnd: string | undefined,
  apiKey: string
): Promise<NormalizedResult[]> {
  const params = new URLSearchParams({
    engine: "google_flights",
    departure_id: origin,
    arrival_id: destination,
    currency: "USD",
    hl: "en",
    api_key: apiKey,
    type: tripType === "one_way" ? "2" : "1",
  });

  // Date params: google_flights requires outbound_date (and return_date for round trip)
  if (dateStart) {
    params.set("outbound_date", dateStart);
    if (tripType === "round_trip") {
      params.set("return_date", dateEnd || dateStart);
    }
  } else {
    // No date provided — use a default 30 days out so the call is valid
    const future = new Date();
    future.setDate(future.getDate() + 30);
    const fallback = future.toISOString().slice(0, 10);
    params.set("outbound_date", fallback);
    if (tripType === "round_trip") {
      const ret = new Date(future);
      ret.setDate(ret.getDate() + 7);
      params.set("return_date", ret.toISOString().slice(0, 10));
    }
  }

  const url = `https://serpapi.com/search.json?${params.toString()}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), SERPAPI_TIMEOUT_MS);

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      console.error(`SerpApi ${origin}→${destination} non-OK:`, response.status);
      return [];
    }
    const json = await response.json();
    // google_flights returns best_flights and other_flights arrays
    const flights = [
      ...(json.best_flights ?? []),
      ...(json.other_flights ?? []),
    ];
    if (flights.length === 0) return [];

    const normalized: NormalizedResult[] = [];
    for (const f of flights) {
      const legs = f.flights ?? [];
      if (legs.length === 0) continue;
      const firstLeg = legs[0];
      const lastLeg = legs[legs.length - 1];
      const departDate =
        (firstLeg.departure_airport?.time ?? "").slice(0, 10) ||
        params.get("outbound_date")!;
      const returnDate =
        tripType === "round_trip"
          ? params.get("return_date") || null
          : null;
      const totalDuration = f.total_duration ?? null;
      const stops = Math.max(0, legs.length - 1);
      const airline = firstLeg.airline ?? null;
      const price = typeof f.price === "number" ? f.price : null;
      if (price == null) continue;

      normalized.push({
        origin_iata: origin,
        destination_iata: destination,
        price,
        depart_date: departDate,
        return_date: returnDate,
        airline,
        stops,
        duration_minutes: totalDuration,
        // SerpApi does not return distance — default to 0.
        // Do NOT use distance_km for sorting/filtering of SerpApi rows.
        distance_km: 0,
        source: "serpapi" as const,
      });
    }
    return normalized;
  } catch (err) {
    console.error(`SerpApi ${origin}→${destination} error:`, err);
    return [];
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchSerpApiFanout(
  destination: string,
  tripType: TripType,
  dateStart: string | undefined,
  dateEnd: string | undefined,
  apiKey: string
): Promise<NormalizedResult[]> {
  // 10 parallel calls. Per plan note: monitor rate limits during early testing.
  // If rate-limited, switch to runWithConcurrency(..., 5, ...) like leg-1.
  const all = await Promise.all(
    TIER1_US_ORIGINS.map((origin) =>
      fetchSerpApiSingle(origin, destination, tripType, dateStart, dateEnd, apiKey)
    )
  );
  return all.flat();
}

// ============================================================
// Merging / filtering / enrichment
// ============================================================

function applyDateWindow(
  results: NormalizedResult[],
  dateStart: string | undefined,
  dateEnd: string | undefined
): NormalizedResult[] {
  if (!dateStart && !dateEnd) return results;
  return results.filter((r) => {
    if (dateStart && r.depart_date < dateStart) return false;
    if (dateEnd && r.depart_date > dateEnd) return false;
    return true;
  });
}

function dedupeByOrigin(results: NormalizedResult[]): NormalizedResult[] {
  const map = new Map<string, NormalizedResult>();
  for (const r of results) {
    const existing = map.get(r.origin_iata);
    // Strict equality tie-breaker: keep the first one seen on exact tie.
    // Lower price wins; no "close enough" logic.
    if (!existing || r.price < existing.price) {
      map.set(r.origin_iata, r);
    }
  }
  return Array.from(map.values());
}

type EnrichedResult = {
  origin_iata: string;
  origin_city: string;
  origin_country: string;
  origin_region: string;
  latitude: number;
  longitude: number;
  price: number;
  depart_date: string;
  return_date: string | null;
  duration_minutes: number;
  stops: number;
  distance_km: number;
  deeplink: string;
  source: "travelpayouts" | "serpapi" | "kiwi";
  leg1_price: number | null;
  total_price: number | null;
  savings_vs_direct: number | null;
};

function enrichResults(
  results: NormalizedResult[],
  airportMap: Map<string, Airport>,
  destination: string,
  marker: string,
  tripType: TripType
): EnrichedResult[] {
  return results
    .map((r): EnrichedResult | null => {
      const airport = airportMap.get(r.origin_iata);
      if (!airport) return null;
      const deeplink = buildDeeplink(
        r.origin_iata,
        destination,
        r.depart_date,
        r.return_date,
        marker,
        tripType
      );
      return {
        origin_iata: r.origin_iata,
        origin_city: airport.city,
        origin_country: airport.country,
        origin_region: airport.region,
        latitude: airport.latitude,
        longitude: airport.longitude,
        price: r.price,
        depart_date: r.depart_date,
        return_date: r.return_date,
        duration_minutes: r.duration_minutes ?? 0,
        stops: r.stops ?? 0,
        distance_km: r.distance_km,
        deeplink,
        source: r.source,
        leg1_price: null,
        total_price: null,
        savings_vs_direct: null,
      };
    })
    .filter((x): x is EnrichedResult => x !== null);
}

// ============================================================
// Main handler
// ============================================================

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return errorResponse("Method not allowed", 405);
  }

  // DEV-ONLY: ?force_refresh=true bypasses cache lookup but still writes after.
  // Not exposed in UI.
  const url = new URL(req.url);
  const forceRefresh = url.searchParams.get("force_refresh") === "true";

  let body: RequestBody;
  try {
    body = await req.json();
  } catch {
    return errorResponse("Invalid JSON body", 400);
  }

  const {
    destination,
    trip_type = "one_way",
    date_start,
    date_end,
    origin_region,
    origin_filter,
    home_airport,
  } = body;

  // Unified origin filter (region | country). Legacy origin_region folds in.
  const originFilter = normalizeOriginFilter(origin_filter, origin_region);
  const filterToken = originFilterToken(originFilter);

  // Validation
  if (!destination || !isValidIATA(destination)) {
    return errorResponse(
      "destination is required and must be a 3-letter uppercase IATA code",
      400
    );
  }
  if (!VALID_TRIP_TYPES.includes(trip_type as TripType)) {
    return errorResponse(
      `trip_type must be one of: ${VALID_TRIP_TYPES.join(", ")}`,
      400
    );
  }
  if (date_start !== undefined && !isValidDate(date_start)) {
    return errorResponse("date_start must be a valid YYYY-MM-DD date", 400);
  }
  if (date_end !== undefined && !isValidDate(date_end)) {
    return errorResponse("date_end must be a valid YYYY-MM-DD date", 400);
  }
  if (date_start && date_end) {
    const start = new Date(date_start);
    const end = new Date(date_end);
    if (end < start) {
      return errorResponse("date_end must be on or after date_start", 400);
    }
    const diffDays = (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays > 31) {
      return errorResponse("Date range must not exceed 31 days", 400);
    }
  }
  if (originFilter !== undefined) {
    if (!VALID_FILTER_TIERS.includes(originFilter.tier)) {
      return errorResponse(
        `origin filter tier must be one of: ${VALID_FILTER_TIERS.join(", ")}`,
        400
      );
    }
    if (
      typeof originFilter.value !== "string" ||
      originFilter.value.length === 0 ||
      originFilter.value.length > 60
    ) {
      return errorResponse("origin filter value must be a non-empty string", 400);
    }
    if (
      originFilter.tier === "region" &&
      !VALID_REGIONS.includes(originFilter.value as Region)
    ) {
      return errorResponse(
        `region filter value must be one of: ${VALID_REGIONS.join(", ")}`,
        400
      );
    }
  }
  if (home_airport !== undefined) {
    if (!isValidIATA(home_airport)) {
      return errorResponse(
        "home_airport must be a 3-letter uppercase IATA code",
        400
      );
    }
    if (home_airport === destination) {
      return errorResponse("home_airport must differ from destination", 400);
    }
  }

  const token = Deno.env.get("TRAVELPAYOUTS_TOKEN");
  if (!token) return errorResponse("Server misconfiguration: missing API token", 500);
  const marker = Deno.env.get("TRAVELPAYOUTS_MARKER");
  if (!marker) return errorResponse("Server misconfiguration: missing marker", 500);
  const serpApiKey = Deno.env.get("SERPAPI_API_KEY");
  // DEV-ONLY: DEBUG_DISABLE_SERPAPI=true forces Travelpayouts-only path
  // for testing the fallback. Not exposed in UI.
  const serpApiDisabled = Deno.env.get("DEBUG_DISABLE_SERPAPI") === "true";

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  // Determine if SerpApi should fire (NA-only gate). Fires when no filter, or a
  // region-tier filter of north_america. Country-tier filters use Travelpayouts only.
  const shouldUseSerpApi =
    !serpApiDisabled &&
    !!serpApiKey &&
    (!originFilter ||
      (originFilter.tier === "region" && originFilter.value === "north_america"));

  // ----- Cache lookup -----
  const cacheKey = computeCacheKey(
    destination,
    filterToken,
    trip_type as TripType,
    date_start,
    date_end
  );

  let cachedBase: NormalizedResult[] | null = null;
  if (!forceRefresh) {
    const cutoff = new Date(Date.now() - CACHE_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const { data: cacheRow, error: cacheErr } = await supabase
      .from("search_cache")
      .select("results, updated_at")
      .eq("cache_key", cacheKey)
      .gte("updated_at", cutoff)
      .maybeSingle();
    if (cacheErr) {
      console.error("Cache lookup error (non-fatal):", cacheErr);
    } else if (cacheRow?.results) {
      cachedBase = cacheRow.results as NormalizedResult[];
      console.log(`Cache HIT: ${cacheKey}`);
    } else {
      console.log(`Cache MISS: ${cacheKey}`);
    }
  } else {
    console.log(`Cache BYPASS (force_refresh): ${cacheKey}`);
  }

  // ----- Overlap fallback for Kiwi-sourced rows (range queries only) -----
  // v36 (2026-06-11): union-of-overlapping-rows. The previous behavior required
  // a single cached window to fully CONTAIN the requested range, which a fan-out
  // of disjoint 7-day windows can never satisfy for the default +/-7 flexible
  // search. Now: fetch every fresh Kiwi-sourced row whose window OVERLAPS the
  // range, merge their results (fresher rows win on collision), dedupe by
  // (origin_iata, depart_date), and filter to the requested range.
  if (!cachedBase && !forceRefresh && date_start && date_end) {
    const overlapCutoff = new Date(
      Date.now() - CACHE_TTL_DAYS * 24 * 60 * 60 * 1000
    ).toISOString();

    let overlapQuery = supabase
      .from("search_cache")
      .select("results, updated_at, window_start, window_end")
      .eq("destination_iata", destination)
      .eq("trip_type", trip_type)
      .lte("window_start", date_end)
      .gte("window_end", date_start)
      .gte("updated_at", overlapCutoff)
      .contains("results", JSON.stringify([{ source: "kiwi" }]))
      .order("updated_at", { ascending: true })
      .limit(30);

    overlapQuery = filterToken
      ? overlapQuery.eq("region_filter", filterToken)
      : overlapQuery.is("region_filter", null);

    const { data: overlapRows, error: overlapErr } = await overlapQuery;
    if (overlapErr) {
      console.error("Overlap lookup error (non-fatal):", overlapErr);
    } else if (overlapRows && overlapRows.length > 0) {
      // Rows are ordered oldest -> newest, so fresher rows overwrite on collision.
      const mergedMap = new Map<string, NormalizedResult>();
      for (const row of overlapRows) {
        const rowResults = (row.results ?? []) as NormalizedResult[];
        for (const r of rowResults) {
          if (r.depart_date < date_start || r.depart_date > date_end) continue;
          mergedMap.set(`${r.origin_iata}|${r.depart_date}`, r);
        }
      }
      const windowed = Array.from(mergedMap.values());
      if (windowed.length > 0) {
        cachedBase = windowed;
        console.log(
          `Overlap HIT (union): ${cacheKey} (${overlapRows.length} rows merged, ${windowed.length} results in range)`
        );
      }
    }
  }



  // ----- Fetch base results (cache miss path) -----
  let baseResults: NormalizedResult[];
  if (cachedBase) {
    baseResults = cachedBase;
  } else {
    const [tpResults, spResults] = await Promise.all([
      fetchTravelpayouts(destination, trip_type as TripType, date_start, token),
      shouldUseSerpApi
        ? fetchSerpApiFanout(
            destination,
            trip_type as TripType,
            date_start,
            date_end,
            serpApiKey!
          )
        : Promise.resolve([] as NormalizedResult[]),
    ]);

    // Filter window for both sources before merging
    const tpFiltered = applyDateWindow(tpResults, date_start, date_end);
    const spFiltered = applyDateWindow(spResults, date_start, date_end);

    // Exclude home_airport itself from gateway candidates
    const merged = [...tpFiltered, ...spFiltered].filter(
      (r) => !home_airport || r.origin_iata !== home_airport
    );

    baseResults = dedupeByOrigin(merged);

    // Write to cache (always, including force_refresh path)
    const { error: upsertErr } = await supabase
      .from("search_cache")
      .upsert(
        {
          cache_key: cacheKey,
          destination_iata: destination,
          region_filter: filterToken ?? null,
          date_window_bucket: cacheKey.split("|")[2],
          window_start: date_start && date_end ? date_start : null,
          window_end: date_start && date_end ? date_end : null,
          trip_type,
          results: baseResults,
        },
        { onConflict: "cache_key" }
      );
    if (upsertErr) {
      console.error("Cache write error (non-fatal):", upsertErr);
    }
  }

  // ----- Region / airport lookup + enrichment -----
  const originCodes = [...new Set(baseResults.map((r) => r.origin_iata))];
  const lookupCodes = home_airport
    ? [...new Set([...originCodes, home_airport, destination])]
    : [...new Set([...originCodes, destination])];

  let airports: Airport[] = [];
  if (lookupCodes.length > 0) {
    const { data, error } = await supabase
      .from("airports")
      .select("*")
      .in("iata_code", lookupCodes);
    if (error) {
      console.error("Airport lookup error:", error);
      return errorResponse("Failed to look up airport data", 500);
    }
    airports = (data as Airport[]) || [];
  }
  const airportMap = new Map(airports.map((a) => [a.iata_code, a]));

  // Origin filter applied AFTER dedup (per plan). region -> airport.region;
  // country -> airport.country. Filter-only (no comparison math) for both tiers.
  let filteredBase = baseResults;
  if (originFilter) {
    const matchCodes = new Set(
      airports
        .filter((a) =>
          originFilter.tier === "region"
            ? a.region === originFilter.value
            : a.country === originFilter.value
        )
        .map((a) => a.iata_code)
    );
    filteredBase = baseResults.filter((r) => matchCodes.has(r.origin_iata));
  }
  // Also exclude home_airport from cached set (cache may predate home_airport input)
  if (home_airport) {
    filteredBase = filteredBase.filter((r) => r.origin_iata !== home_airport);
  }

  let enriched = enrichResults(
    filteredBase,
    airportMap,
    destination,
    marker,
    trip_type as TripType
  );

  // Default sort: price ascending
  enriched.sort((a, b) => a.price - b.price);

  // ----- Home-airport enrichment (per-user, never cached) -----
  let directFlight: {
    available: boolean;
    price: number | null;
    depart_date: string | null;
  } = { available: false, price: null, depart_date: null };

  if (home_airport) {
    const directResult = await fetchPriceForOriginDest(
      home_airport,
      destination,
      trip_type as TripType,
      token,
      date_start,
      date_end
    );
    if (directResult) {
      directFlight = {
        available: true,
        price: directResult.value,
        depart_date: directResult.depart_date,
      };
    }

    const topGateways = enriched.slice(0, LEG1_TOP_N);
    const leg1Results = await runWithConcurrency(
      topGateways,
      LEG1_CONCURRENCY,
      (g) =>
        fetchPriceForOriginDest(
          home_airport,
          g.origin_iata,
          trip_type as TripType,
          token,
          date_start,
          date_end
        )
    );

    const leg1Map = new Map<string, number>();
    topGateways.forEach((g, i) => {
      const r = leg1Results[i];
      if (r) leg1Map.set(g.origin_iata, r.value);
    });

    // v1 simplification: round-trip + home_airport uses two-segment one-way pattern.
    // Four-segment expansion (home → gateway → dest → gateway → home) deferred post-launch.
    enriched = enriched.map((g) => {
      const leg1 = leg1Map.get(g.origin_iata);
      if (leg1 == null) return g;
      const total = leg1 + g.price;
      const savings =
        directFlight.price != null ? directFlight.price - total : null;

      // Multi-city deeplink for the stitched two-leg booking handoff.
      // LEG2_DATE = LEG1_DATE + 3 days. v1 intentional: if leg2Date falls outside
      // the user's stated date_end window, that's acceptable — stopover travelers
      // are implicitly flexible and can adjust on Aviasales. Refinement deferred.
      const leg2Date = date_start ? addDaysISO(date_start, 3) : null;
      const newDeeplink =
        date_start && leg2Date
          ? buildMultiCityDeeplink(
              home_airport,
              g.origin_iata,
              destination,
              date_start,
              leg2Date,
              marker
            )
          : g.deeplink; // defensive fallback to existing single-leg URL

      return {
        ...g,
        deeplink: newDeeplink,
        leg1_price: leg1,
        total_price: total,
        savings_vs_direct: savings,
      };
    });

    // Sort: total_price asc, nulls last (gateway price as fallback)
    enriched.sort((a, b) => {
      const at = a.total_price;
      const bt = b.total_price;
      if (at != null && bt != null) return at - bt;
      if (at != null) return -1;
      if (bt != null) return 1;
      return a.price - b.price;
    });
  }

  return new Response(
    JSON.stringify({
      results: enriched,
      direct_flight: directFlight,
    }),
    {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    }
  );
});
