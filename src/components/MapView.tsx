import { useMemo, useState } from "react";
import { MapContainer, TileLayer } from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-cluster";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import type { FlightResult } from "@/components/FlightResultCard";
import type { TripType } from "@/components/SearchForm";
import { computePriceTiers, getDisplayPrice } from "./map/priceTiers";
import { OriginMarker } from "./map/OriginMarker";
import { DestinationMarker } from "./map/DestinationMarker";
import { FitBounds } from "./map/FitBounds";
import { MarkerSheet } from "./map/MarkerSheet";
import { clusterIconFactory } from "./map/markerIcons";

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

export function MapView({
  results,
  destination,
  tripType,
  showRegion,
  homeCity,
  destinationCity,
}: MapViewProps) {
  const [selected, setSelected] = useState<FlightResult | null>(null);

  // Filter to results with valid coords (defensive — origins should always have them).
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
    () => (cluster: L.MarkerCluster) => {
      const children = cluster.getAllChildMarkers();
      let min = Infinity;
      for (const m of children) {
        // We stash price on options; fall back to parsing icon HTML if absent.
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
          className="h-full w-full"
          worldCopyJump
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
            iconCreateFunction={iconCreateFunction}
          >
            {plottable.map((flight) => (
              <OriginMarkerWrapper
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
 * Thin wrapper: stamps a numeric price into the underlying Leaflet marker
 * options so the cluster iconCreateFunction can compute min price without
 * re-parsing icon HTML.
 */
function OriginMarkerWrapper({
  flight,
  tier,
  onSelect,
}: {
  flight: FlightResult;
  tier: ReturnType<ReturnType<typeof computePriceTiers>["tierFor"]>;
  onSelect: (f: FlightResult) => void;
}) {
  // Patch options post-mount via ref.
  const price = Math.round(getDisplayPrice(flight));
  return (
    <OriginMarkerWithPrice
      flight={flight}
      tier={tier}
      price={price}
      onSelect={onSelect}
    />
  );
}

import { useEffect, useRef } from "react";
import { Marker } from "react-leaflet";
import { originPillIcon } from "./map/markerIcons";

function OriginMarkerWithPrice({
  flight,
  tier,
  price,
  onSelect,
}: {
  flight: FlightResult;
  tier: ReturnType<ReturnType<typeof computePriceTiers>["tierFor"]>;
  price: number;
  onSelect: (f: FlightResult) => void;
}) {
  const ref = useRef<L.Marker | null>(null);
  const icon = useMemo(() => originPillIcon(tier, price), [tier, price]);

  useEffect(() => {
    if (ref.current) {
      (ref.current.options as { _treverraPrice?: number })._treverraPrice =
        price;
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
