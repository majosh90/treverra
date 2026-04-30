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

interface DestinationAutocompleteProps {
  value: AirportSelection | null;
  onChange: (selection: AirportSelection | null) => void;
  placeholder?: string;
  triggerClassName?: string;
}

interface AirportRow {
  iata_code: string;
  city: string;
  country: string;
  latitude: number;
  longitude: number;
}

export function DestinationAutocomplete({ value, onChange, placeholder = "Where are you going?", triggerClassName }: DestinationAutocompleteProps) {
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
          {value ? (
            <span className="truncate">{displayValue}</span>
          ) : (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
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
