import type { FlightResult } from "@/components/FlightResultCard";
import type { TripType } from "@/components/SearchForm";

interface MapViewProps {
  results: FlightResult[];
  destination: {
    iata_code: string;
    city: string;
    latitude: number;
    longitude: number;
  };
  tripType: TripType;
  showRegion: boolean;
  homeCity?: string;
  destinationCity?: string;
}

/**
 * Placeholder. Real Leaflet implementation lands in step 5.
 */
export function MapView({ results, destination }: MapViewProps) {
  return (
    <div className="flex h-[60vh] min-h-[420px] w-full items-center justify-center rounded-xl border border-dashed border-border bg-muted/30 p-6 text-center">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-foreground">
          Map view coming next
        </p>
        <p className="text-xs text-muted-foreground">
          {results.length} {results.length === 1 ? "result" : "results"} ready
          to plot · destination {destination.city} ({destination.iata_code})
        </p>
      </div>
    </div>
  );
}
