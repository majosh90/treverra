import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { FlightResultCard, type FlightResult } from "@/components/FlightResultCard";
import type { SearchParams } from "@/components/SearchForm";

interface SearchResultsProps {
  searchParams: SearchParams | null;
  onClearRegion: () => void;
}

async function fetchFlights(params: SearchParams): Promise<FlightResult[]> {
  const body: Record<string, string> = {
    destination: params.destination.iata_code,
    trip_type: params.trip_type,
  };
  if (params.date_start) body.date_start = params.date_start;
  if (params.date_end) body.date_end = params.date_end;
  if (params.origin_region) body.origin_region = params.origin_region;

  const { data, error } = await supabase.functions.invoke("search-flights", {
    body,
  });

  if (error) {
    throw new Error(error.message || "Failed to fetch flights");
  }

  return data as FlightResult[];
}

export function SearchResults({ searchParams, onClearRegion }: SearchResultsProps) {
  const { data, isLoading, isError, error } = useQuery<FlightResult[]>({
    queryKey: [
      "search-flights",
      searchParams?.destination.iata_code,
      searchParams?.date_start,
      searchParams?.date_end,
      searchParams?.origin_region,
      searchParams?.trip_type,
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

  if (!data || data.length === 0) {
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

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {data.length} {data.length === 1 ? "route" : "routes"} found
      </p>
      {data.map((flight) => (
        <FlightResultCard
          key={`${flight.origin_iata}-${flight.depart_date}`}
          flight={flight}
          tripType={searchParams.trip_type}
          showRegion={showRegion}
        />
      ))}
    </div>
  );
}
