import { useSearchParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAirportCity } from "@/hooks/useAirportCity";

export interface FlightCTAProps {
  to?: string;
  label?: string;
}

function normalizeIata(input: string | null | undefined): string | null {
  if (!input) return null;
  const trimmed = input.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(trimmed) ? trimmed : null;
}

export function FlightCTA({ to, label }: FlightCTAProps) {
  const [searchParams] = useSearchParams();

  const resolved =
    normalizeIata(to) ?? normalizeIata(searchParams.get("to"));

  // Only fetch city if we need it for the auto-label.
  const needsCity = Boolean(resolved) && !label;
  const { data: city } = useAirportCity(needsCity ? resolved : null);

  const href = resolved ? `/?destination=${resolved}` : "/";

  const computedLabel =
    label ??
    (resolved ? `Find flights to ${city ?? resolved}` : "Search flights");

  return (
    <div className="my-6 not-prose">
      <Button
        asChild
        size="lg"
        className="h-12 sm:h-14 w-full sm:w-auto px-6 text-base"
      >
        <a href={href} target="_blank" rel="noopener noreferrer">
          {computedLabel}
          <ArrowRight className="ml-2 h-5 w-5" />
        </a>
      </Button>
    </div>
  );
}

export default FlightCTA;
