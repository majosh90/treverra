import { useMemo } from "react";
import { Marker } from "react-leaflet";
import type { FlightResult } from "@/components/FlightResultCard";
import { getDisplayPrice, type PriceTier } from "./priceTiers";
import { originPillIcon } from "./markerIcons";

interface OriginMarkerProps {
  flight: FlightResult;
  tier: PriceTier;
  onSelect: (f: FlightResult) => void;
}

export function OriginMarker({ flight, tier, onSelect }: OriginMarkerProps) {
  const price = Math.round(getDisplayPrice(flight));
  const icon = useMemo(() => originPillIcon(tier, price), [tier, price]);

  return (
    <Marker
      position={[flight.latitude, flight.longitude]}
      icon={icon}
      eventHandlers={{
        click: () => onSelect(flight),
      }}
    />
  );
}
