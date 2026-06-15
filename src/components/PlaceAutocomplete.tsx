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
import { MapPin, Globe } from "lucide-react";
import { COUNTRIES } from "@/lib/accounts/countries";
import { cn } from "@/lib/utils";

export interface PlaceSelection {
  kind: "city" | "country";
  country: string;
  city: string | null;
  metro_code: string | null;
  label: string;
}

interface PlaceAutocompleteProps {
  value: PlaceSelection | null;
  onChange: (selection: PlaceSelection | null) => void;
  /** "city" = cities only (origin); "place" = countries + cities (wishlist). */
  mode?: "city" | "place";
  /** "airports" = cities that have airports (origins must be flyable); "cities" = full world cities (wishlist). */
  source?: "airports" | "cities";
  placeholder?: string;
  triggerClassName?: string;
}

interface AirportRow {
  city: string;
  country: string;
  metro_code: string | null;
}

export function PlaceAutocomplete({
  value,
  onChange,
  mode = "place",
  source = "airports",
  placeholder = "Search a city or country…",
  triggerClassName,
}: PlaceAutocompleteProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cities, setCities] = useState<PlaceSelection[]>([]);
  const [countries, setCountries] = useState<PlaceSelection[]>([]);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const search = useCallback(
    async (q: string) => {
      if (q.length < 2) {
        setCities([]);
        setCountries([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      const ql = q.toLowerCase();

      if (source === "cities") {
        const { data } = await supabase
          .from("cities")
          .select("name, country")
          .ilike("name", `%${q}%`)
          .order("population", { ascending: false })
          .limit(8);
        const rows = (data ?? []) as { name: string; country: string }[];
        setCities(
          rows.map((r) => ({
            kind: "city" as const,
            country: r.country,
            city: r.name,
            metro_code: null,
            label: `${r.name}, ${r.country}`,
          })),
        );
        setCountries(
          mode === "place"
            ? COUNTRIES.filter((c) => c.toLowerCase().includes(ql))
                .slice(0, 6)
                .map((c) => ({ kind: "country" as const, country: c, city: null, metro_code: null, label: c }))
            : [],
        );
        setLoading(false);
        return;
      }

      // airports source — origins must be flyable
      const pattern = `%${q}%`;
      const { data } = await supabase
        .from("airports")
        .select("city, country, metro_code")
        .or(`city.ilike.${pattern},country.ilike.${pattern}`)
        .limit(80);
      const rows = (data ?? []) as AirportRow[];
      const cityMap = new Map<string, PlaceSelection>();
      for (const r of rows) {
        if (!r.city.toLowerCase().includes(ql)) continue;
        const key = `${r.city}|${r.country}`;
        const existing = cityMap.get(key);
        if (existing) {
          if (!existing.metro_code && r.metro_code) existing.metro_code = r.metro_code;
        } else {
          cityMap.set(key, { kind: "city", country: r.country, city: r.city, metro_code: r.metro_code, label: `${r.city}, ${r.country}` });
        }
      }
      setCities([...cityMap.values()].slice(0, 8));
      if (mode === "place") {
        const countrySet = new Set<string>();
        for (const r of rows) if (r.country.toLowerCase().includes(ql)) countrySet.add(r.country);
        setCountries([...countrySet].slice(0, 6).map((c) => ({ kind: "country" as const, country: c, city: null, metro_code: null, label: c })));
      } else {
        setCountries([]);
      }
      setLoading(false);
    },
    [mode, source],
  );

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => search(query), 200);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, search]);

  const pick = (sel: PlaceSelection) => {
    onChange(sel);
    setOpen(false);
    setQuery("");
  };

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
          {value ? <span className="truncate">{value.label}</span> : <span className="text-muted-foreground">{placeholder}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder={mode === "city" ? "Search a city…" : "Search a city or country…"}
            value={query}
            onValueChange={setQuery}
          />
          <CommandList>
            {loading && <div className="py-4 text-center text-sm text-muted-foreground">Searching…</div>}
            {!loading && query.length >= 2 && cities.length === 0 && countries.length === 0 && (
              <CommandEmpty>No matches found.</CommandEmpty>
            )}
            {countries.length > 0 && (
              <CommandGroup heading="Countries">
                {countries.map((c) => (
                  <CommandItem key={`co-${c.country}`} value={`co-${c.country}`} onSelect={() => pick(c)} className="min-h-[44px] cursor-pointer">
                    <Globe className="mr-2 h-4 w-4 text-muted-foreground" />
                    {c.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {cities.length > 0 && (
              <CommandGroup heading="Cities">
                {cities.map((c) => (
                  <CommandItem key={`ci-${c.label}`} value={`ci-${c.label}`} onSelect={() => pick(c)} className="min-h-[44px] cursor-pointer">
                    <MapPin className="mr-2 h-4 w-4 text-muted-foreground" />
                    {c.label}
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
