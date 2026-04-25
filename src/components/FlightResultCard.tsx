import { ExternalLink } from "lucide-react";
import { format, parseISO } from "date-fns";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { TripType } from "@/components/SearchForm";

export interface FlightResult {
  origin_iata: string;
  origin_city: string;
  origin_country: string;
  origin_region: string;
  latitude: number;
  longitude: number;
  price: number;
  depart_date: string;
  return_date: string | null;
  duration_minutes: number;
  stops: number;
  // NOTE: distance_km defaults to 0 for SerpApi-sourced rows (SerpApi does not
  // return distance). Do NOT use this field for sorting or filtering.
  distance_km: number;
  deeplink: string;
  leg1_price?: number | null;
  total_price?: number | null;
  savings_vs_direct?: number | null;
}

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function formatRegionLabel(region: string): string {
  return region
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

interface FlightResultCardProps {
  flight: FlightResult;
  tripType: TripType;
  showRegion: boolean;
  homeCity?: string;
  destinationCity?: string;
}

export function FlightResultCard({
  flight,
  tripType,
  showRegion,
  homeCity,
  destinationCity,
}: FlightResultCardProps) {
  const depart = parseISO(flight.depart_date);
  const returnDate = flight.return_date ? parseISO(flight.return_date) : null;

  const durationLabel =
    tripType === "one_way"
      ? `Flight time: ${formatDuration(flight.duration_minutes)}`
      : `Round-trip time: ${formatDuration(flight.duration_minutes)}`;

  const dateDisplay =
    tripType === "one_way" || !returnDate
      ? format(depart, "MMM d, yyyy")
      : `${format(depart, "MMM d")} → ${format(returnDate, "MMM d, yyyy")}`;

  const hasTwoLeg =
    flight.leg1_price != null &&
    flight.total_price != null &&
    homeCity != null &&
    destinationCity != null;

  const savings = flight.savings_vs_direct;

  return (
    <Card className="w-full">
      <CardContent className="flex flex-col gap-3 p-4">
        {/* Origin city + region */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-lg font-semibold leading-tight text-foreground">
              {flight.origin_city}, {flight.origin_country}
            </h3>
            {showRegion && (
              <Badge variant="secondary" className="mt-1 text-xs font-normal">
                {formatRegionLabel(flight.origin_region)}
              </Badge>
            )}
          </div>

          {/* Price */}
          {!hasTwoLeg && (
            <div className="text-right shrink-0">
              <span className="text-xl font-bold text-foreground">
                from ${flight.price}
              </span>
              <span className="block text-xs text-muted-foreground">
                (recent low)
              </span>
            </div>
          )}
        </div>

        {/* Two-leg breakdown */}
        {hasTwoLeg && (
          <div className="flex flex-col gap-1 rounded-md bg-muted/50 p-3">
            <p className="text-sm text-muted-foreground">
              <span className="text-foreground">{homeCity}</span> →{" "}
              <span className="text-foreground">{flight.origin_city}</span>: $
              {flight.leg1_price}
            </p>
            <p className="text-sm text-muted-foreground">
              <span className="text-foreground">{flight.origin_city}</span> →{" "}
              <span className="text-foreground">{destinationCity}</span>: $
              {flight.price}
            </p>
            <p className="text-base font-semibold text-foreground">
              = ${flight.total_price} total
            </p>
            {/* Savings line — omit only when null (direct unavailable) */}
            {savings != null && savings > 0 && (
              <p className="text-sm font-medium text-primary">
                Save ~${Math.round(savings)} vs direct
              </p>
            )}
            {savings != null && savings <= 0 && (
              <p className="text-xs text-muted-foreground">
                Direct is ~${Math.abs(Math.round(savings))} cheaper
              </p>
            )}
          </div>
        )}

        {/* Dates + duration + stops */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span>{dateDisplay}</span>
          <span>{durationLabel}</span>
          {flight.stops === 0 ? (
            <Badge variant="outline" className="text-xs">
              Nonstop
            </Badge>
          ) : (
            <Badge variant="outline" className="text-xs">
              {flight.stops} {flight.stops === 1 ? "stop" : "stops"}
            </Badge>
          )}
        </div>

        {/* CTA — always links to leg-2 (gateway -> destination) deeplink */}
        <Button
          asChild
          variant="default"
          className="w-full min-h-[44px] mt-1"
        >
          <a
            href={flight.deeplink}
            target="_blank"
            rel="noopener noreferrer"
          >
            View Deal
            <ExternalLink className="ml-2 h-4 w-4" />
          </a>
        </Button>
      </CardContent>
    </Card>
  );
}
