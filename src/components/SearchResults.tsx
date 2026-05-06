import { Fragment } from "react";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FlightResultCard, type FlightResult } from "@/components/FlightResultCard";
import { ComparisonBanner } from "@/components/ComparisonBanner";
import { MapView } from "@/components/MapView";
import { PostLink } from "@/components/search/PostLink";
import { useResultsView } from "@/hooks/useResultsView";
import { usePostsByDestination } from "@/hooks/usePostsByDestination";
import type { SearchParams } from "@/components/SearchForm";

interface SearchResultsProps {
  searchParams: SearchParams | null;
  onClearRegion: () => void;
}

interface DirectFlight {
  available: boolean;
  price: number | null;
  depart_date: string | null;
}

interface SearchFlightsResponse {
  results: FlightResult[];
  direct_flight: DirectFlight;
}

async function fetchFlights(
  params: SearchParams
): Promise<SearchFlightsResponse> {
  const body: Record<string, string> = {
    destination: params.destination.iata_code,
    trip_type: params.trip_type,
  };
  if (params.date_start) body.date_start = params.date_start;
  if (params.date_end) body.date_end = params.date_end;
  if (params.origin_region) body.origin_region = params.origin_region;
  if (params.home_airport) body.home_airport = params.home_airport.iata_code;

  const { data, error } = await supabase.functions.invoke("search-flights", {
    body,
  });

  if (error) {
    throw new Error(error.message || "Failed to fetch flights");
  }

  return data as SearchFlightsResponse;
}

export function SearchResults({ searchParams, onClearRegion }: SearchResultsProps) {
  const [view, setView] = useResultsView();
  const { data: postsByIata } = usePostsByDestination();

  const { data, isLoading, isError } = useQuery<SearchFlightsResponse>({
    queryKey: [
      "search-flights",
      searchParams?.destination.iata_code,
      searchParams?.date_start,
      searchParams?.date_end,
      searchParams?.origin_region,
      searchParams?.trip_type,
      searchParams?.home_airport?.iata_code,
    ],
    queryFn: () => fetchFlights(searchParams!),
    enabled: !!searchParams,
    staleTime: 15 * 60 * 1000,
  });

  if (!searchParams) return null;

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[180px] w-full rounded-xl" />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>
          Something went wrong loading flights. Please try again.
        </AlertDescription>
      </Alert>
    );
  }

  const allResults = data?.results ?? [];
  const directFlight = data?.direct_flight;
  const results = searchParams.home_airport
    ? allResults.filter((r) => r.leg1_price != null)
    : allResults;

  if (results.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 py-12 text-center">
        <p className="text-sm text-muted-foreground">
          No flights found for this destination. Try widening your date range or
          removing the region filter.
        </p>
        <Button variant="outline" onClick={onClearRegion}>
          Clear filters
        </Button>
      </div>
    );
  }

  const showRegion = !searchParams.origin_region;
  const homeCity = searchParams.home_airport?.city;
  const destinationCity = searchParams.destination.city;
  const showBanner =
    !!searchParams.home_airport &&
    !!directFlight?.available &&
    directFlight.price != null;

  const showNoDirectHint =
    !!searchParams.home_airport &&
    !!homeCity &&
    results.length > 0 &&
    results.some((r) => r.leg1_price != null) &&
    !directFlight?.available;

  const mapDisabled = results.length === 0;
  const activeView = mapDisabled && view === "map" ? "list" : view;

  return (
    <div className="flex flex-col gap-4">
      {showBanner && homeCity && directFlight?.price != null && (
        <ComparisonBanner
          homeCity={homeCity}
          destinationCity={destinationCity}
          price={directFlight.price}
        />
      )}

      {showNoDirectHint && (
        <Alert>
          <AlertDescription>
            No direct {homeCity} → {destinationCity} pricing in this window.
            Two-leg options below.
          </AlertDescription>
        </Alert>
      )}

      <Tabs
        value={activeView}
        onValueChange={(v) => setView(v as "list" | "map")}
        className="w-full"
      >
        <TabsList className="grid h-11 w-full grid-cols-2">
          <TabsTrigger value="list" className="min-h-[44px]">
            List
          </TabsTrigger>
          <TabsTrigger
            value="map"
            disabled={mapDisabled}
            className="min-h-[44px]"
          >
            Map
          </TabsTrigger>
        </TabsList>

        <TabsContent value="list" className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {results.length} {results.length === 1 ? "route" : "routes"} found
          </p>
          {results.map((flight, idx) => {
            const destIata = searchParams.destination.iata_code;
            const postsForDest = postsByIata?.get(destIata);
            return (
              <Fragment key={`${flight.origin_iata}-${flight.depart_date}-${idx}`}>
                <FlightResultCard
                  flight={flight}
                  tripType={searchParams.trip_type}
                  showRegion={showRegion}
                  homeCity={homeCity}
                  destinationCity={destinationCity}
                />
                {postsForDest && postsForDest.length > 0 && (
                  <PostLink
                    iata={destIata}
                    originIata={flight.origin_iata}
                    posts={postsForDest}
                  />
                )}
              </Fragment>
            );
          })}
        </TabsContent>

        <TabsContent value="map">
          <MapView
            results={results}
            destination={{
              iata_code: searchParams.destination.iata_code,
              city: searchParams.destination.city,
              latitude: searchParams.destination.latitude,
              longitude: searchParams.destination.longitude,
            }}
            tripType={searchParams.trip_type}
            showRegion={showRegion}
            homeCity={homeCity}
            destinationCity={destinationCity}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
