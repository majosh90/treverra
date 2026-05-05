import { useRef } from "react";
import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  DestinationAutocomplete,
  type AirportSelection,
} from "@/components/DestinationAutocomplete";

export interface DestinationLabel {
  iata_code: string;
  city: string | null;
  country: string | null;
}

interface MultiDestinationSelectProps {
  value: string[];
  initialLabels?: DestinationLabel[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}

export function MultiDestinationSelect({
  value,
  initialLabels = [],
  onChange,
  disabled,
}: MultiDestinationSelectProps) {
  // Cache iata -> label info, persists across renders
  const labelCache = useRef<Map<string, DestinationLabel>>(new Map());

  // Seed cache with initial labels on first render (and any new ones)
  for (const lbl of initialLabels) {
    if (!labelCache.current.has(lbl.iata_code)) {
      labelCache.current.set(lbl.iata_code, lbl);
    }
  }

  const handleAdd = (sel: AirportSelection | null) => {
    if (!sel) return;
    if (value.includes(sel.iata_code)) return;
    labelCache.current.set(sel.iata_code, {
      iata_code: sel.iata_code,
      city: sel.city,
      country: sel.country,
    });
    onChange([...value, sel.iata_code]);
  };

  const removeAt = (i: number) => {
    onChange(value.slice(0, i).concat(value.slice(i + 1)));
  };

  const formatChip = (iata: string) => {
    const lbl = labelCache.current.get(iata);
    if (lbl?.city) return `${lbl.city} (${iata})`;
    return iata;
  };

  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {value.map((iata, i) => (
            <Badge
              key={`${iata}-${i}`}
              variant="secondary"
              className="h-9 pl-3 pr-1 gap-1 text-sm font-normal"
            >
              <span className="truncate max-w-[220px]">{formatChip(iata)}</span>
              <button
                type="button"
                aria-label={`Remove ${formatChip(iata)}`}
                disabled={disabled}
                onClick={() => removeAt(i)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-background/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </Badge>
          ))}
        </div>
      )}
      <DestinationAutocomplete
        value={null}
        onChange={handleAdd}
        placeholder="Add a destination…"
      />
    </div>
  );
}
