import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { supabase } from "@/integrations/supabase/client";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format, differenceInCalendarDays, addDays, subDays } from "date-fns";

// --- Fare-CTA deeplink helpers (LINK-AND-UTM-SPEC.md §2) ---
// Email fare CTAs land on `/` with: o_tier,o,d,g,dm,td,fx,m,tt,sn (+ UTMs).
function parseYmd(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isNaN(d.getTime()) ? null : d;
}
// Mirror of the edge re-pricing core's resolveWindow so the deeplinked search
// uses the same date window the email priced against.
function resolveDeeplinkWindow(
  dm: string | null, td: string | null, fx: number | null, months: number[] | null,
): { start: Date; end: Date; target?: Date; flex?: number; mode: "flexible" | "range" } | null {
  if ((dm === "flexible" || (dm == null && td)) && td) {
    const t = parseYmd(td);
    if (t) { const f = fx ?? 7; return { start: subDays(t, f), end: addDays(t, f), target: t, flex: f, mode: "flexible" }; }
  }
  if (dm === "months" && months && months.length) {
    const now = new Date();
    const month = Math.min(...months);
    let year = now.getFullYear();
    if (month < now.getMonth() + 1) year += 1;
    const start = new Date(year, month - 1, 1);
    return { start, end: addDays(start, 14), mode: "range" };
  }
  return null; // "any"/unknown → no explicit window (search uses its default)
}
function parseMonthsCsv(raw: string | null): number[] | null {
  if (!raw) return null;
  const out = raw.split(",").map((s) => parseInt(s.trim(), 10)).filter((n) => n >= 1 && n <= 12);
  return out.length ? out : null;
}
import { CalendarIcon, Minus, Plus, Search, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DestinationAutocomplete,
  type AirportSelection,
} from "@/components/DestinationAutocomplete";
import { isGatewaySearchEnabled } from "@/lib/featureFlags";
import { useAuth } from "@/contexts/AuthContext";
import { loadPreferredOrigins, resolveOriginFilter, type PreferredOrigin } from "@/lib/accounts/origins";

const HOME_AIRPORT_KEY = "treverra:home_airport";

const REGIONS = [
  { value: "europe", label: "Europe" },
  { value: "north_america", label: "North America" },
  { value: "central_america", label: "Central America" },
  { value: "south_america", label: "South America" },
  { value: "africa", label: "Africa" },
  { value: "middle_east", label: "Middle East" },
  { value: "south_asia", label: "South Asia" },
  { value: "east_asia", label: "East Asia" },
  { value: "southeast_asia", label: "Southeast Asia" },
  { value: "oceania", label: "Oceania" },
] as const;

const regionValues = REGIONS.map((r) => r.value);

// NA sub-regions (Build 3.1). ACTIVATED 2026-06-22 (PRD-na-subregion-activation.md):
// backend verified ready on treverra-dev (airports.region_code tagged; cache warmed;
// origin_gateway_fares + search-gateways accept the values). "North America — all" keeps
// the existing `north_america` continent filter alongside them (both levels retained).
// These map to airports.region_code (na_east / na_west / na_central).
const NA_SUBREGIONS = [
  { value: "na_east", label: "Eastern North America" },
  { value: "na_west", label: "Western North America" },
  { value: "na_central", label: "Central North America" },
] as const;

const naSubregionValues = NA_SUBREGIONS.map((r) => r.value);
// Region-tier values the form may submit: continents + the activated NA sub-regions.
const allRegionValues = [...regionValues, ...naSubregionValues];

const searchFormSchema = z
  .object({
    homeAirport: z
      .object({
        iata_code: z.string().min(1),
        city: z.string().min(1),
        country: z.string().min(1),
        latitude: z.number(),
        longitude: z.number(),
      })
      .nullable()
      .optional(),
    destination: z
      .object({
        iata_code: z.string().min(1),
        city: z.string().min(1),
        country: z.string().min(1),
        latitude: z.number(),
        longitude: z.number(),
      })
      .nullable()
      .refine((val): val is AirportSelection => val !== null, {
        message: "Destination is required",
      }),
    tripType: z.enum(["one_way", "round_trip"]),
    dateMode: z.enum(["flexible", "range"]),
    targetDate: z.date().optional(),
    flexibility: z.number().min(1).max(15),
    rangeStart: z.date().optional(),
    rangeEnd: z.date().optional(),
    originRegion: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.dateMode === "flexible") {
      if (!data.targetDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Please pick a date",
          path: ["targetDate"],
        });
      }
    }
    if (data.dateMode === "range") {
      if (!data.rangeStart) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Please pick a start date",
          path: ["rangeStart"],
        });
      }
      if (!data.rangeEnd) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Please pick an end date",
          path: ["rangeEnd"],
        });
      }
      if (data.rangeStart && data.rangeEnd) {
        const diff = differenceInCalendarDays(data.rangeEnd, data.rangeStart);
        if (diff < 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "End date must be after start date",
            path: ["rangeEnd"],
          });
        } else if (diff > 30) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Date range cannot exceed 31 days",
            path: ["rangeEnd"],
          });
        }
      }
    }
    if (
      data.homeAirport &&
      data.destination &&
      data.homeAirport.iata_code === data.destination.iata_code
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Home airport must differ from destination",
        path: ["homeAirport"],
      });
    }
  });

type SearchFormValues = z.infer<typeof searchFormSchema>;

export type TripType = "one_way" | "round_trip";

export interface SearchParams {
  destination: AirportSelection;
  trip_type: TripType;
  date_start?: string;
  date_end?: string;
  date_mode?: "flexible" | "range";
  target_date?: string;
  flexibility?: number;
  origin_region?: string;
  home_airport?: AirportSelection;
  origin?: { tier: string; value: string; label: string };
}

interface SearchFormProps {
  onSearch: (params: SearchParams) => void;
}

function loadHomeAirport(): AirportSelection | null {
  try {
    const raw = localStorage.getItem(HOME_AIRPORT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.iata_code === "string" &&
      typeof parsed.city === "string" &&
      typeof parsed.country === "string" &&
      typeof parsed.latitude === "number" &&
      typeof parsed.longitude === "number"
    ) {
      return parsed as AirportSelection;
    }
    // Schema mismatch (older entry missing lat/lon) — silently drop.
    localStorage.removeItem(HOME_AIRPORT_KEY);
  } catch {
    // ignore
  }
  return null;
}

export function SearchForm({ onSearch }: SearchFormProps) {
  const form = useForm<SearchFormValues>({
    resolver: zodResolver(searchFormSchema),
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: {
      homeAirport: null,
      destination: null,
      tripType: "one_way",
      dateMode: "flexible",
      flexibility: 7,
      originRegion: undefined,
    },
  });

  const { user } = useAuth();
  const [preferredOrigins, setPreferredOrigins] = useState<PreferredOrigin[]>([]);
  const [selectedOrigin, setSelectedOrigin] = useState<{ tier: string; value: string; label: string } | null>(null);
  const [selectedOriginId, setSelectedOriginId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) { setPreferredOrigins([]); return; }
    let ignore = false;
    loadPreferredOrigins(user.id).then((o) => { if (!ignore) setPreferredOrigins(o); });
    return () => { ignore = true; };
  }, [user]);

  const onPickPreferredOrigin = async (o: PreferredOrigin) => {
    const resolved = await resolveOriginFilter(o);
    if (!resolved) return;
    setSelectedOrigin(resolved);
    setSelectedOriginId(o.id);
    form.setValue("homeAirport", null, { shouldValidate: false });
    try { localStorage.removeItem(HOME_AIRPORT_KEY); } catch { /* ignore */ }
  };

  // Hydrate home airport from localStorage on mount
  useEffect(() => {
    const stored = loadHomeAirport();
    if (stored) {
      form.setValue("homeAirport", stored, { shouldValidate: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [searchParams, setSearchParams] = useSearchParams();

  // Read a full fare-CTA deeplink (?d=...&o_tier=...&dm=...) → prefill the form
  // AND auto-run the search, so every email fare CTA lands on a live result.
  // Legacy `?destination=IATA` stays prefill-only (no auto-run) for back-compat.
  const lookupAirport = async (iata: string): Promise<AirportSelection | null> => {
    const { data, error } = await supabase
      .from("airports")
      .select("iata_code, city, country, latitude, longitude")
      .eq("iata_code", iata)
      .maybeSingle();
    return !error && data ? (data as AirportSelection) : null;
  };

  useEffect(() => {
    const rawD = searchParams.get("d");
    const rawLegacy = searchParams.get("destination");
    const rawDest = rawD ?? rawLegacy;
    if (!rawDest) return;
    const autoRun = !!rawD; // only the spec `d` param triggers an auto-run

    const destIata = rawDest.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(destIata)) {
      setSearchParams({}, { replace: true });
      return;
    }

    // capture params before we clear them
    const oTier = (searchParams.get("o_tier") || "").trim().toLowerCase() || null;
    const oVal = (searchParams.get("o") || "").trim() || null;
    // `g` (pinned gateway) is intentionally not consumed yet — see note below.
    const dm = (searchParams.get("dm") || "").trim().toLowerCase() || null;
    const td = (searchParams.get("td") || "").trim() || null;
    const fxRaw = searchParams.get("fx");
    const fx = fxRaw != null && /^\d+$/.test(fxRaw) ? Math.min(15, Math.max(1, parseInt(fxRaw, 10))) : null;
    const months = parseMonthsCsv(searchParams.get("m"));
    const tt = (searchParams.get("tt") || "").trim().toLowerCase();
    const tripType: TripType = tt === "round_trip" ? "round_trip" : "one_way";

    let cancelled = false;
    (async () => {
      const dest = await lookupAirport(destIata);
      if (cancelled || !dest) { setSearchParams({}, { replace: true }); return; }

      // Always prefill the visible destination.
      if (!form.getValues("destination")) {
        form.setValue("destination", dest, { shouldValidate: false, shouldDirty: false });
      }

      if (!autoRun) { setSearchParams({}, { replace: true }); return; }

      // ---- Origin: region (display) / airport (home) / country|city (params only) ----
      const params: SearchParams = { destination: dest, trip_type: tripType };
      let homeAirport: AirportSelection | null = null;
      if (oTier === "region" && oVal && (allRegionValues as readonly string[]).includes(oVal)) {
        form.setValue("originRegion", oVal, { shouldValidate: false });
        params.origin_region = oVal;
      } else if (oTier === "airport" && oVal && /^[A-Z]{3}$/.test(oVal.toUpperCase())) {
        homeAirport = await lookupAirport(oVal.toUpperCase());
        if (homeAirport) {
          form.setValue("homeAirport", homeAirport, { shouldValidate: false });
          params.home_airport = homeAirport;
          try { localStorage.setItem(HOME_AIRPORT_KEY, JSON.stringify(homeAirport)); } catch { /* ignore */ }
        }
      } else if ((oTier === "country" || oTier === "city") && oVal) {
        params.origin = { tier: oTier, value: oVal, label: oVal };
      }
      // default origin (region/north_america) is applied downstream by GatewayResults

      // ---- Dates: same window the email priced against ----
      const win = resolveDeeplinkWindow(dm, td, fx, months);
      form.setValue("tripType", tripType, { shouldValidate: false });
      if (win) {
        params.date_start = format(win.start, "yyyy-MM-dd");
        params.date_end = format(win.end, "yyyy-MM-dd");
        if (win.mode === "flexible" && win.target) {
          form.setValue("dateMode", "flexible", { shouldValidate: false });
          form.setValue("targetDate", win.target, { shouldValidate: false });
          form.setValue("flexibility", win.flex ?? 7, { shouldValidate: false });
          params.date_mode = "flexible";
          params.target_date = format(win.target, "yyyy-MM-dd");
          params.flexibility = win.flex ?? 7;
        } else {
          form.setValue("dateMode", "range", { shouldValidate: false });
          form.setValue("rangeStart", win.start, { shouldValidate: false });
          form.setValue("rangeEnd", win.end, { shouldValidate: false });
          params.date_mode = "range";
        }
      }
      // Note: `g` (pinned gateway) and `sn` (stay nights) are carried in the email
      // for fidelity but not consumed by the gateway search yet — the saved gateway
      // still appears in the ranked results. (Future: highlight/pin g, honor sn.)

      setSearchParams({}, { replace: true });
      onSearch(params); // auto-run
    })();

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dateMode = form.watch("dateMode");
  const pivot = isGatewaySearchEnabled(); // hide one-way/round-trip toggle in the pivot (always one-way)

  const [targetDateOpen, setTargetDateOpen] = useState(false);
  const [rangeStartOpen, setRangeStartOpen] = useState(false);
  const [rangeEndOpen, setRangeEndOpen] = useState(false);

  function onSubmit(data: SearchFormValues) {
    const params: SearchParams = {
      destination: data.destination as AirportSelection,
      trip_type: data.tripType,
    };

    if (data.homeAirport) {
      params.home_airport = data.homeAirport as AirportSelection;
    }

    if (selectedOrigin && !data.homeAirport) {
      params.origin = selectedOrigin;
    }

    if (data.dateMode === "flexible" && data.targetDate) {
      const start = subDays(data.targetDate, data.flexibility);
      const end = addDays(data.targetDate, data.flexibility);
      params.date_start = format(start, "yyyy-MM-dd");
      params.date_end = format(end, "yyyy-MM-dd");
      params.date_mode = "flexible";
      params.target_date = format(data.targetDate, "yyyy-MM-dd");
      params.flexibility = data.flexibility;
    } else if (data.dateMode === "range" && data.rangeStart && data.rangeEnd) {
      params.date_start = format(data.rangeStart, "yyyy-MM-dd");
      params.date_end = format(data.rangeEnd, "yyyy-MM-dd");
      params.date_mode = "range";
    }

    if (
      data.originRegion &&
      (allRegionValues as readonly string[]).includes(data.originRegion)
    ) {
      params.origin_region = data.originRegion;
    }

    onSearch(params);
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
        {/* Destination */}
        <FormField
          control={form.control}
          name="destination"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Destination</FormLabel>
              <FormControl>
                <DestinationAutocomplete
                  value={field.value}
                  onChange={field.onChange}
                  triggerClassName="bg-card"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Origin region (promoted under Destination). NA sub-regions gated until coverage. */}
        <FormField
          control={form.control}
          name="originRegion"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Origin region</FormLabel>
              <Select
                value={field.value ?? "all"}
                onValueChange={(v) =>
                  field.onChange(v === "all" ? undefined : v)
                }
              >
                <FormControl>
                  <SelectTrigger className="min-h-[44px] bg-card">
                    <SelectValue placeholder="All origins" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="all">All origins</SelectItem>
                  <SelectGroup>
                    <SelectLabel>North America</SelectLabel>
                    <SelectItem value="north_america">
                      North America — all
                    </SelectItem>
                    {NA_SUBREGIONS.map((r) => (
                      <SelectItem key={r.value} value={r.value}>
                        {r.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                  <SelectGroup>
                    <SelectLabel>Other regions</SelectLabel>
                    {REGIONS.filter((r) => r.value !== "north_america").map(
                      (r) => (
                        <SelectItem key={r.value} value={r.value}>
                          {r.label}
                        </SelectItem>
                      )
                    )}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Home airport (optional, persisted) */}
        <FormField
          control={form.control}
          name="homeAirport"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Flying from (optional)</FormLabel>
              <FormControl>
                <div className="relative">
                  <DestinationAutocomplete
                    value={(field.value as AirportSelection | null | undefined) ?? null}
                    placeholder="Where are you flying from?"
                    triggerClassName="bg-card"
                    quickPicks={user && preferredOrigins.length > 0
                      ? preferredOrigins.map((o) => ({ id: o.id, label: o.city, onSelect: () => void onPickPreferredOrigin(o) }))
                      : undefined}
                    displayOverride={selectedOriginId ? (selectedOrigin?.label ?? null) : null}
                    onChange={(selection) => {
                      field.onChange(selection);
                      if (selection) { setSelectedOrigin(null); setSelectedOriginId(null); }
                      try {
                        if (selection) {
                          localStorage.setItem(
                            HOME_AIRPORT_KEY,
                            JSON.stringify(selection)
                          );
                        } else {
                          localStorage.removeItem(HOME_AIRPORT_KEY);
                        }
                      } catch {
                        // ignore storage errors
                      }
                    }}
                  />
                  {(field.value || selectedOriginId) && (
                    <button
                      type="button"
                      aria-label="Clear flying from"
                      onClick={(e) => {
                        e.stopPropagation();
                        field.onChange(null);
                        setSelectedOrigin(null);
                        setSelectedOriginId(null);
                        try {
                          localStorage.removeItem(HOME_AIRPORT_KEY);
                        } catch {
                          // ignore
                        }
                      }}
                      className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Trip type toggle */}
        {!pivot && (
          <FormField
            control={form.control}
            name="tripType"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Trip type</FormLabel>
                <Tabs
                  defaultValue="one_way"
                  value={field.value}
                  onValueChange={field.onChange}
                  className="w-full"
                >
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="one_way">One way</TabsTrigger>
                    <TabsTrigger value="round_trip">Round trip</TabsTrigger>
                  </TabsList>
                </Tabs>
              </FormItem>
            )}
          />
        )}

        {/* Date mode toggle */}
        <FormField
          control={form.control}
          name="dateMode"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Travel dates</FormLabel>
              <Tabs
                value={field.value}
                onValueChange={field.onChange}
                className="w-full"
              >
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="flexible">Flexible dates</TabsTrigger>
                  <TabsTrigger value="range">Specific range</TabsTrigger>
                </TabsList>
              </Tabs>
            </FormItem>
          )}
        />

        {/* Flexible date controls */}
        {dateMode === "flexible" && (
          <div className="space-y-4">
            <FormField
              control={form.control}
              name="targetDate"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>Around this date</FormLabel>
                  <Popover open={targetDateOpen} onOpenChange={setTargetDateOpen}>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full justify-start text-left font-normal min-h-[44px] bg-card",
                            !field.value && "text-muted-foreground"
                          )}
                        >
                          <CalendarIcon className="mr-2 h-4 w-4" />
                          {field.value
                            ? format(field.value, "PPP")
                            : "Pick a date"}
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={field.value}
                        onSelect={(date) => { field.onChange(date); setTargetDateOpen(false); }}
                        disabled={(date) => date < new Date()}
                        initialFocus
                        className={cn("p-3 pointer-events-auto")}
                      />
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="flexibility"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>± {field.value} days</FormLabel>
                  <div className="flex items-center gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="min-h-[44px] min-w-[44px] bg-card"
                      disabled={field.value <= 1}
                      onClick={() => field.onChange(Math.max(1, field.value - 1))}
                    >
                      <Minus className="h-4 w-4" />
                    </Button>
                    <span className="flex-1 text-center text-sm text-muted-foreground">
                      {field.value === 15
                        ? "Max flexibility"
                        : `${field.value * 2 + 1}-day window`}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="min-h-[44px] min-w-[44px] bg-card"
                      disabled={field.value >= 15}
                      onClick={() =>
                        field.onChange(Math.min(15, field.value + 1))
                      }
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        )}

        {/* Specific range controls */}
        {dateMode === "range" && (
          <div className="grid grid-cols-2 gap-3">
            <FormField
              control={form.control}
              name="rangeStart"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>Start date</FormLabel>
                  <Popover open={rangeStartOpen} onOpenChange={setRangeStartOpen}>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full justify-start text-left font-normal min-h-[44px] text-xs sm:text-sm bg-card",
                            !field.value && "text-muted-foreground"
                          )}
                        >
                          <CalendarIcon className="mr-1 h-4 w-4 shrink-0" />
                          {field.value
                            ? format(field.value, "MMM d, yyyy")
                            : "Start"}
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={field.value}
                        onSelect={(date) => { field.onChange(date); setRangeStartOpen(false); }}
                        disabled={(date) => date < new Date()}
                        initialFocus
                        className={cn("p-3 pointer-events-auto")}
                      />
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="rangeEnd"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>End date</FormLabel>
                  <Popover open={rangeEndOpen} onOpenChange={setRangeEndOpen}>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full justify-start text-left font-normal min-h-[44px] text-xs sm:text-sm bg-card",
                            !field.value && "text-muted-foreground"
                          )}
                        >
                          <CalendarIcon className="mr-1 h-4 w-4 shrink-0" />
                          {field.value
                            ? format(field.value, "MMM d, yyyy")
                            : "End"}
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={field.value}
                        onSelect={(date) => { field.onChange(date); setRangeEndOpen(false); }}
                        disabled={(date) => date < new Date()}
                        initialFocus
                        className={cn("p-3 pointer-events-auto")}
                      />
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        )}

        {/* Submit */}
        <Button
          type="submit"
          className="w-full min-h-[44px]"
          size="lg"
        >
          <Search className="mr-2 h-4 w-4" />
          Search flights
        </Button>
      </form>
    </Form>
  );
}
