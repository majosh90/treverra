import { useMemo } from "react";
import { Marker, Tooltip } from "react-leaflet";
import { destinationIcon } from "./markerIcons";

interface DestinationMarkerProps {
  latitude: number;
  longitude: number;
  city: string;
  iata: string;
}

/**
 * Visually distinct from origin pills. Non-interactive: no click handler,
 * tooltip on hover only (mobile users see it on tap-and-hold; that's fine).
 */
export function DestinationMarker({
  latitude,
  longitude,
  city,
  iata,
}: DestinationMarkerProps) {
  const icon = useMemo(() => destinationIcon(), []);
  return (
    <Marker
      position={[latitude, longitude]}
      icon={icon}
      interactive={true}
      keyboard={false}
    >
      <Tooltip direction="top" offset={[0, -16]} opacity={1} permanent={false}>
        Destination: {city} ({iata})
      </Tooltip>
    </Marker>
  );
}
