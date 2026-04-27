import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-cluster";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import type { FlightResult } from "@/components/FlightResultCard";
import type { TripType } from "@/components/SearchForm";
import { computePriceTiers, getDisplayPrice, type PriceTier } from "./map/priceTiers";
import { DestinationMarker } from "./map/DestinationMarker";
import { FitBounds } from "./map/FitBounds";
import { MarkerSheet } from "./map/MarkerSheet";
import { clusterIconFactory, originPillIcon } from "./map/markerIcons";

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

// leaflet.markercluster types aren't bundled with @types/leaflet.
// Minimal shape we use from the cluster passed to iconCreateFunction.
interface ClusterLike {
  getAllChildMarkers: () => L.Marker[];
  getChildCount: () => number;
}

export function MapView({
  results,
  destination,
  tripType,
  showRegion,
  homeCity,
  destinationCity,
}: MapViewProps) {
  const [selected, setSelected] = useState<FlightResult | null>(null);

  // Defensive: only plot results with valid, non-zero coordinates.
  const plottable = useMemo(
    () =>
      results.filter(
        (r) =>
          Number.isFinite(r.latitude) &&
          Number.isFinite(r.longitude) &&
          !(r.latitude === 0 && r.longitude === 0),
      ),
    [results],
  );

  const tiers = useMemo(() => computePriceTiers(plottable), [plottable]);

  const fitPoints = useMemo<Array<[number, number]>>(
    () => [
      [destination.latitude, destination.longitude],
      ...plottable.map((r) => [r.latitude, r.longitude] as [number, number]),
    ],
    [plottable, destination.latitude, destination.longitude],
  );

  // Cluster: uniform neutral; label = "$min · count"
  const iconCreateFunction = useMemo(
    () => (cluster: ClusterLike) => {
      const children = cluster.getAllChildMarkers();
      let min = Infinity;
      for (const m of children) {
        const p = (m.options as { _treverraPrice?: number })._treverraPrice;
        if (typeof p === "number" && p < min) min = p;
      }
      if (!Number.isFinite(min)) min = 0;
      return clusterIconFactory(Math.round(min), cluster.getChildCount());
    },
    [],
  );

  return (
    <>
      <div className="relative h-[60vh] min-h-[420px] w-full overflow-hidden rounded-xl border border-border">
        <MapContainer
          center={[destination.latitude, destination.longitude]}
          zoom={3}
          scrollWheelZoom
          worldCopyJump
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <FitBounds points={fitPoints} />

          <DestinationMarker
            latitude={destination.latitude}
            longitude={destination.longitude}
            city={destination.city}
            iata={destination.iata_code}
          />

          <MarkerClusterGroup
            chunkedLoading
            showCoverageOnHover={false}
            spiderfyOnMaxZoom
            maxClusterRadius={50}
            iconCreateFunction={iconCreateFunction as L.MarkerClusterGroupOptions["iconCreateFunction"]}
          >
            {plottable.map((flight) => (
              <OriginMarkerInline
                key={`${flight.origin_iata}-${flight.depart_date}`}
                flight={flight}
                tier={tiers.tierFor(flight)}
                onSelect={setSelected}
              />
            ))}
          </MarkerClusterGroup>
        </MapContainer>
      </div>

      <MarkerSheet
        flight={selected}
        open={selected !== null}
        onOpenChange={(o) => !o && setSelected(null)}
        tripType={tripType}
        showRegion={showRegion}
        homeCity={homeCity}
        destinationCity={destinationCity}
      />
    </>
  );
}

/**
 * Inline marker that stamps its numeric display price into the underlying
 * Leaflet marker options. The cluster iconCreateFunction reads this to
 * compute min price without parsing icon HTML.
 */
function OriginMarkerInline({
  flight,
  tier,
  onSelect,
}: {
  flight: FlightResult;
  tier: PriceTier;
  onSelect: (f: FlightResult) => void;
}) {
  const price = Math.round(getDisplayPrice(flight));
  const icon = useMemo(() => originPillIcon(tier, price), [tier, price]);
  const ref = useRef<L.Marker | null>(null);

  useEffect(() => {
    if (ref.current) {
      (ref.current.options as { _treverraPrice?: number })._treverraPrice = price;
    }
  }, [price]);

  return (
    <Marker
      ref={(m) => {
        ref.current = m;
        if (m) {
          (m.options as { _treverraPrice?: number })._treverraPrice = price;
        }
      }}
      position={[flight.latitude, flight.longitude]}
      icon={icon}
      eventHandlers={{ click: () => onSelect(flight) }}
    />
  );
}
