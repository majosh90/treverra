import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { MapPin } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AirportSelection {
  iata_code: string;
  city: string;
  country: string;
  latitude: number;
  longitude: number;
}

interface QuickPick { id: string; label: string; onSelect: () => void; }

interface DestinationAutocompleteProps {
  value: AirportSelection | null;
  onChange: (selection: AirportSelection | null) => void;
  placeholder?: string;
  triggerClassName?: string;
  /** Optional chips rendered at the top of the dropdown (e.g. preferred origins). */
  quickPicks?: QuickPick[];
  /** Overrides the trigger label (e.g. when a quick-pick is active and `value` is null). */
  displayOverride?: string | null;
}

interface AirportRow {
  iata_code: string;
  city: string;
  country: string;
  latitude: number;
  longitude: number;
}

export function DestinationAutocomplete({ value, onChange, placeholder = "Where are you going?", triggerClassName, quickPicks, displayOverride }: DestinationAutocompleteProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<AirportRow[]>([]);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const search = useCallback(async (q: string) => {
    if (q.length < 1) {
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const pattern = `%${q}%`;
    const { data, error } = await supabase
      .from("airports")
      .select("iata_code, city, country, latitude, longitude")
      .or(`city.ilike.${pattern},iata_code.ilike.${pattern}`)
      .limit(8);

    if (!error && data) {
      setResults(data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    debounceRef.current = setTimeout(() => {
      search(query);
    }, 200);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, search]);

  const handleSelect = (iata: string) => {
    const airport = results.find((r) => r.iata_code === iata);
    if (airport) {
      onChange({
        iata_code: airport.iata_code,
        city: airport.city,
        country: airport.country,
        latitude: airport.latitude,
        longitude: airport.longitude,
      });
    }
    setOpen(false);
    setQuery("");
  };

  const displayValue = value
    ? `${value.city} (${value.iata_code}) — ${value.country}`
    : "";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn("w-full justify-start text-left font-normal min-h-[44px]", triggerClassName)}
        >
          <MapPin className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
          {displayOverride ? (
            <span className="truncate">{displayOverride}</span>
          ) : value ? (
            <span className="truncate">{displayValue}</span>
          ) : (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
        {quickPicks && quickPicks.length > 0 && (
          <div className="border-b border-border p-2">
            <p className="px-1 pb-1 text-xs text-muted-foreground">Preferred origins</p>
            <div className="flex flex-wrap gap-1.5">
              {quickPicks.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => { q.onSelect(); setOpen(false); }}
                  className="rounded-full border border-border bg-background px-3 py-1 text-xs text-foreground hover:bg-accent"
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Search city or airport code…"
            value={query}
            onValueChange={setQuery}
          />
          <CommandList>
            {loading && (
              <div className="py-4 text-center text-sm text-muted-foreground">
                Searching…
              </div>
            )}
            {!loading && query.length > 0 && results.length === 0 && (
              <CommandEmpty>No airports found.</CommandEmpty>
            )}
            {results.length > 0 && (
              <CommandGroup>
                {results.map((airport) => (
                  <CommandItem
                    key={airport.iata_code}
                    value={airport.iata_code}
                    onSelect={handleSelect}
                    className="min-h-[44px] cursor-pointer"
                  >
                    {airport.city} ({airport.iata_code}) — {airport.country}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
