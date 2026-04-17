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

const VALID_TRIP_TYPES = ["one_way", "round_trip"] as const;
type TripType = (typeof VALID_TRIP_TYPES)[number];

interface RequestBody {
  destination: string;
  trip_type?: TripType;
  date_start?: string;
  date_end?: string;
  origin_region?: Region;
  home_airport?: string;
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

const LEG1_TOP_N = 10;
const LEG1_CONCURRENCY = 5;
const LEG1_TIMEOUT_MS = 6000;

function buildDeeplink(
  origin: string,
  destination: string,
  departDate: string,
  returnDate: string,
  marker: string,
  tripType: TripType
): string {
  const formatDate = (d: string) => {
    const [, mm, dd] = d.split("-");
    return `${dd}${mm}`;
  };
  const path =
    tripType === "one_way"
      ? `/search/${origin}${formatDate(departDate)}${destination}1`
      : `/search/${origin}${formatDate(departDate)}${destination}${formatDate(returnDate)}1`;
  return `https://www.aviasales.com${path}?marker=${marker}`;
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

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return errorResponse("Method not allowed", 405);
  }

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
    home_airport,
  } = body;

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

  if (
    origin_region !== undefined &&
    !VALID_REGIONS.includes(origin_region as Region)
  ) {
    return errorResponse(
      `origin_region must be one of: ${VALID_REGIONS.join(", ")}`,
      400
    );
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
  if (!token) {
    return errorResponse("Server misconfiguration: missing API token", 500);
  }

  const marker = Deno.env.get("TRAVELPAYOUTS_MARKER");
  if (!marker) {
    return errorResponse("Server misconfiguration: missing marker", 500);
  }

  const params = new URLSearchParams({
    destination,
    currency: "usd",
    limit: "100",
    sorting: "price",
    token,
  });

  if (trip_type === "one_way") {
    params.set("one_way", "true");
  }

  if (date_start) {
    params.set("period_type", "month");
    params.set("beginning_of_period", buildBeginningOfPeriod(date_start));
  }

  const apiUrl = `https://api.travelpayouts.com/v2/prices/latest?${params.toString()}`;

  let apiData: { data: TravelpayoutsResult[] };
  try {
    const response = await fetch(apiUrl);
    if (!response.ok) {
      const text = await response.text();
      console.error("Travelpayouts API error:", response.status, text);
      return errorResponse("Flight data provider returned an error", 502);
    }
    apiData = await response.json();
  } catch (err) {
    console.error("Travelpayouts fetch error:", err);
    return errorResponse("Failed to reach flight data provider", 502);
  }

  if (!apiData?.data || !Array.isArray(apiData.data)) {
    return errorResponse("Unexpected response from flight data provider", 502);
  }

  let results = apiData.data;

  if (date_start || date_end) {
    results = results.filter((r) => {
      if (date_start && r.depart_date < date_start) return false;
      if (date_end && r.depart_date > date_end) return false;
      return true;
    });
  }

  // Exclude home_airport itself from gateway candidates (nonsensical: home -> home -> dest)
  if (home_airport) {
    results = results.filter((r) => r.origin !== home_airport);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  const originCodes = [...new Set(results.map((r) => r.origin))];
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

  if (origin_region) {
    const regionCodes = new Set(
      airports.filter((a) => a.region === origin_region).map((a) => a.iata_code)
    );
    results = results.filter((r) => regionCodes.has(r.origin));
  }

  // Build base enriched list (gateway flights from Query 1)
  type EnrichedResult = {
    origin_iata: string;
    origin_city: string;
    origin_country: string;
    origin_region: string;
    latitude: number;
    longitude: number;
    price: number;
    depart_date: string;
    return_date: string;
    duration_minutes: number;
    stops: number;
    distance_km: number;
    deeplink: string;
    leg1_price: number | null;
    total_price: number | null;
    savings_vs_direct: number | null;
  };

  let enriched: EnrichedResult[] = results
    .map((r): EnrichedResult | null => {
      const airport = airportMap.get(r.origin);
      if (!airport) return null;

      const deeplink = buildDeeplink(
        r.origin,
        r.destination,
        r.depart_date,
        r.return_date,
        marker,
        trip_type as TripType
      );

      return {
        origin_iata: r.origin,
        origin_city: airport.city,
        origin_country: airport.country,
        origin_region: airport.region,
        latitude: airport.latitude,
        longitude: airport.longitude,
        price: r.value,
        depart_date: r.depart_date,
        return_date: r.return_date,
        duration_minutes: r.duration,
        stops: r.number_of_changes,
        distance_km: r.distance,
        deeplink,
        leg1_price: null,
        total_price: null,
        savings_vs_direct: null,
      };
    })
    .filter((x): x is EnrichedResult => x !== null);

  // Default sort by gateway price ascending
  enriched.sort((a, b) => a.price - b.price);

  // Direct flight + leg-1 enrichment (only when home_airport provided)
  let directFlight: {
    available: boolean;
    price: number | null;
    depart_date: string | null;
  } = { available: false, price: null, depart_date: null };

  if (home_airport) {
    // Query 2: direct home -> destination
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

    // Query 3: leg-1 prices for top N gateways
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

    enriched = enriched.map((g) => {
      const leg1 = leg1Map.get(g.origin_iata);
      if (leg1 == null) return g;
      const total = leg1 + g.price;
      const savings = directFlight.price != null ? directFlight.price - total : null;
      return {
        ...g,
        leg1_price: leg1,
        total_price: total,
        savings_vs_direct: savings,
      };
    });

    // Sort: total_price asc, nulls last (fall back to gateway price for null totals)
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
