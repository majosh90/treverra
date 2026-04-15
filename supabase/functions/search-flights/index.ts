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

interface RequestBody {
  destination: string;
  date_start?: string;
  date_end?: string;
  origin_region?: Region;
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

// Build Aviasales search deeplink from flight data
// Format: /search/{origin}{DDMM}{destination}{DDMM}1
function buildDeeplink(
  origin: string,
  destination: string,
  departDate: string,
  returnDate: string,
  marker: string
): string {
  const formatDate = (d: string) => {
    const [, mm, dd] = d.split("-");
    return `${dd}${mm}`;
  };
  const path = `/search/${origin}${formatDate(departDate)}${destination}${formatDate(returnDate)}1`;
  return `https://www.aviasales.com${path}?marker=${marker}`;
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return errorResponse("Method not allowed", 405);
  }

  // Parse and validate input
  let body: RequestBody;
  try {
    body = await req.json();
  } catch {
    return errorResponse("Invalid JSON body", 400);
  }

  const { destination, date_start, date_end, origin_region } = body;

  if (!destination || !isValidIATA(destination)) {
    return errorResponse(
      "destination is required and must be a 3-letter uppercase IATA code",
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

  // Build Travelpayouts API URL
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

  // If date_start provided, add period params for the month containing date_start
  if (date_start) {
    const d = new Date(date_start);
    const beginningOfPeriod = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
    params.set("period_type", "month");
    params.set("beginning_of_period", beginningOfPeriod);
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

  // Post-fetch date filter: the API returns the entire month's cache,
  // so we must filter to entries within [date_start, date_end]
  if (date_start || date_end) {
    results = results.filter((r) => {
      if (date_start && r.depart_date < date_start) return false;
      if (date_end && r.depart_date > date_end) return false;
      return true;
    });
  }

  // Create Supabase client for airport lookups
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  // Fetch all airports we need (by the origin IATA codes in results)
  const originCodes = [...new Set(results.map((r) => r.origin))];

  let airports: Airport[] = [];
  if (originCodes.length > 0) {
    const { data, error } = await supabase
      .from("airports")
      .select("*")
      .in("iata_code", originCodes);

    if (error) {
      console.error("Airport lookup error:", error);
      return errorResponse("Failed to look up airport data", 500);
    }
    airports = (data as Airport[]) || [];
  }

  const airportMap = new Map(airports.map((a) => [a.iata_code, a]));

  // Region filter: server-side, after API response
  if (origin_region) {
    const regionCodes = new Set(
      airports.filter((a) => a.region === origin_region).map((a) => a.iata_code)
    );
    results = results.filter((r) => regionCodes.has(r.origin));
  }

  // Enrich results and build deeplinks
  const enriched = results
    .map((r) => {
      const airport = airportMap.get(r.origin);
      if (!airport) return null; // skip origins not in our airports table

      // Deeplink: link field includes leading slash, no extra slash needed
      const deeplink = `https://www.aviasales.com${r.link}?marker=${marker}`;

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
      };
    })
    .filter(Boolean);

  // Sort by price ascending (should already be sorted, but enforce)
  enriched.sort((a, b) => a!.price - b!.price);

  return new Response(JSON.stringify(enriched), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status: 200,
  });
});
