import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { FlightResultCard, type FlightResult } from "@/components/FlightResultCard";
import type { TripType } from "@/components/SearchForm";

interface MarkerSheetProps {
  flight: FlightResult | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tripType: TripType;
  showRegion: boolean;
  homeCity?: string;
  destinationCity?: string;
}

export function MarkerSheet({
  flight,
  open,
  onOpenChange,
  tripType,
  showRegion,
  homeCity,
  destinationCity,
}: MarkerSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto">
        <SheetHeader className="mb-3">
          <SheetTitle className="text-left">
            {flight ? `${flight.origin_city} (${flight.origin_iata})` : ""}
          </SheetTitle>
        </SheetHeader>
        {flight && (
          <FlightResultCard
            flight={flight}
            tripType={tripType}
            showRegion={showRegion}
            homeCity={homeCity}
            destinationCity={destinationCity}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
