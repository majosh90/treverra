import { useEffect, useMemo, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import {
  PlaneTakeoff, Plane, Moon, ExternalLink, ArrowLeft, Loader2, ChevronRight, Minus, Plus,
  Bookmark, BookmarkCheck,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { SearchParams } from "@/components/SearchForm";
import { usePostsByDestination, type PostLinkData } from "@/hooks/usePostsByDestination";
import { PostLink } from "@/components/search/PostLink";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { isAccountsEnabled } from "@/lib/featureFlags";
import { originOf } from "@/lib/analytics";
import { saveGatewayForUser, saveRouteForUser, type RouteSaveInput } from "@/lib/accounts/savedSearches";

interface GatewayRoute {
  gateway_iata: string;
  gateway_city: string | null;
  leg1_origin: string;
  leg1_price: number;
  leg1_stops: number | null;
  leg1_depart: string;
  leg2_price: number;
  leg2_stops: number | null;
  leg2_depart: string;
  leg2_source: "cache" | "live";
  total: number;
  direct_compare: { state: "save" | "premium" | "none" | "hide"; amount: number | null };
  deeplink_leg1: string;
  deeplink_leg2: string;
}
interface GatewayResponse {
  baseline: number | null;
  routes: GatewayRoute[];
  needs_live?: string[];
}

interface OriginFilter { tier: string; value: string; }

function deriveOriginFilter(p: SearchParams): OriginFilter {
  if (p.origin) return { tier: p.origin.tier, value: p.origin.value };
  if (p.home_airport) return { tier: "airport", value: p.home_airport.iata_code };
  return { tier: "region", value: p.origin_region ?? "north_america" };
}

function mergeRoutes(a: GatewayRoute[], b: GatewayRoute[]): GatewayRoute[] {
  const byGateway = new Map<string, GatewayRoute>();
  for (const r of [...a, ...b]) byGateway.set(r.gateway_iata, r);
  return [...byGateway.values()].sort((x, y) => x.total - y.total);
}

function fmt(d: string): string {
  try { return format(parseISO(d), "MMM d"); } catch { return d; }
}
function stopsLabel(stops: number | null): string {
  if (stops == null) return "";
  return stops === 0 ? "direct" : `${stops} stop${stops === 1 ? "" : "s"}`;
}

export function GatewayResults({ searchParams }: { searchParams: SearchParams }) {
  const originFilter = useMemo(() => deriveOriginFilter(searchParams), [searchParams]);
  const { data: postsByIata } = usePostsByDestination();
  const [routes, setRoutes] = useState<GatewayRoute[]>([]);
  const [, setBaseline] = useState<number | null>(null);
  const [phase, setPhase] = useState<"loading" | "streaming" | "done" | "error">("loading");
  const [pendingLive, setPendingLive] = useState(0);
  const [selected, setSelected] = useState<GatewayRoute | null>(null);

  useEffect(() => {
    let cancelled = false;
    const baseBody = {
      destination: searchParams.destination.iata_code,
      origin_filter: originFilter,
      ...(searchParams.date_start ? { date_start: searchParams.date_start } : {}),
      ...(searchParams.date_end ? { date_end: searchParams.date_end } : {}),
    };

    async function run() {
      setPhase("loading"); setRoutes([]); setSelected(null); setPendingLive(0);

      const { data, error } = await supabase.functions.invoke("search-gateways", { body: baseBody });
      if (cancelled) return;
      if (error) { setPhase("error"); return; }
      const initial = data as GatewayResponse;
      setRoutes(initial.routes ?? []);
      setBaseline(initial.baseline ?? null);

      const needs = initial.needs_live ?? [];
      if (needs.length === 0) { setPhase("done"); return; }

      setPhase("streaming"); setPendingLive(needs.length);
      const { data: liveData, error: liveErr } = await supabase.functions.invoke("search-gateways", {
        body: { ...baseBody, live_gateways: needs },
      });
      if (cancelled) return;
      if (!liveErr && liveData) {
        const live = (liveData as GatewayResponse).routes ?? [];
        setRoutes((prev) => mergeRoutes(prev, live));
      }
      setPendingLive(0); setPhase("done");
    }
    run();
    return () => { cancelled = true; };
  }, [searchParams, originFilter]);

  const destCity = searchParams.destination.city;

  if (phase === "loading") {
    return (
      <div className="flex flex-col gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[88px] w-full rounded-xl" />
        ))}
      </div>
    );
  }
  if (phase === "error") {
    return (
      <Alert variant="destructive">
        <AlertDescription>Something went wrong finding side quests. Please try again.</AlertDescription>
      </Alert>
    );
  }

  async function repriceRoute(gatewayIata: string, stayNights: number): Promise<GatewayRoute | null> {
    const body = {
      destination: searchParams.destination.iata_code,
      origin_filter: originFilter,
      ...(searchParams.date_start ? { date_start: searchParams.date_start } : {}),
      ...(searchParams.date_end ? { date_end: searchParams.date_end } : {}),
      live_gateways: [gatewayIata],
      stay_nights: stayNights,
    };
    const { data, error } = await supabase.functions.invoke("search-gateways", { body });
    if (error || !data) return null;
    return ((data as GatewayResponse).routes ?? [])[0] ?? null;
  }

  if (selected) {
    return (
      <GatewayItinerary
        route={selected}
        destCity={destCity}
        searchParams={searchParams}
        posts={postsByIata?.get(selected.gateway_iata)}
        reprice={repriceRoute}
        onBack={() => setSelected(null)}
      />
    );
  }
  if (phase === "done" && routes.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">
        No side quests on this route yet — try widening your dates or switching your origin.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-medium text-foreground">Your side quest on the way to {destCity}</h2>
        <p className="text-sm text-muted-foreground">
          Spend a few days discovering somewhere new before continuing on to your final destination.
        </p>
      </div>

      {phase === "streaming" && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Charting {pendingLive} more side {pendingLive === 1 ? "quest" : "quests"}…
        </p>
      )}

      {routes.map((r) => {
        const posts = postsByIata?.get(r.gateway_iata);
        return (
          <div key={r.gateway_iata} className="flex flex-col gap-1">
            <GatewayRouteCard route={r} destCity={destCity} onSelect={() => setSelected(r)} />
            {posts && posts.length > 0 && <PostLink iata={r.gateway_iata} posts={posts} />}
          </div>
        );
      })}
    </div>
  );
}

function SavingsChip({ cmp, gatewayCity }: { cmp: GatewayRoute["direct_compare"]; gatewayCity: string | null }) {
  if (cmp.state === "save" && cmp.amount != null) {
    return (
      <Badge className="border-transparent bg-primary/10 font-medium text-primary hover:bg-primary/10">
        Save ${cmp.amount} vs flying direct
      </Badge>
    );
  }
  if (cmp.state === "premium" && cmp.amount != null) {
    return (
      <Badge className="border-transparent bg-muted-foreground/10 font-normal text-muted-foreground hover:bg-muted-foreground/10">
        Only ${cmp.amount} more{gatewayCity ? ` to add ${gatewayCity}` : ""}
      </Badge>
    );
  }
  return null;
}

function GatewayRouteCard({
  route, destCity, onSelect,
}: { route: GatewayRoute; destCity: string; onSelect: () => void }) {
  const city = route.gateway_city ?? route.gateway_iata;
  const { user } = useAuth();
  const { toast } = useToast();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const onBookmark = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    if (!user) {
      toast({ title: "Sign in to save", description: "Save gateways you like to your account." });
      return;
    }
    setBusy(true);
    const { error } = await saveGatewayForUser(user.id, route.gateway_iata);
    setBusy(false);
    if (error) {
      toast({ variant: "destructive", title: "Couldn't save", description: error.message });
      return;
    }
    setSaved(true);
    toast({ title: "Gateway saved", description: `${city} added to your saved gateways.` });
  };

  return (
    <Card className="w-full cursor-pointer border-border transition-shadow hover:shadow-md" onClick={onSelect}>
      <CardContent className="flex flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <Moon className="h-3.5 w-3.5 shrink-0" /> 3 nights in {city}
            </p>
            <h3 className="truncate text-base font-medium text-foreground">
              {route.leg1_origin} → {city} → {destCity}
            </h3>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {isAccountsEnabled() && (
              <button
                type="button"
                onClick={onBookmark}
                disabled={busy}
                aria-label={saved ? `${city} saved` : `Save ${city} gateway`}
                aria-pressed={saved}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                {saved ? <BookmarkCheck className="h-4 w-4 text-primary" /> : <Bookmark className="h-4 w-4" />}
              </button>
            )}
            <span className="text-lg font-semibold text-foreground">${route.total}</span>
          </div>
        </div>

        <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <PlaneTakeoff className="h-3.5 w-3.5 shrink-0" />
            {fmt(route.leg1_depart)} · leg 1 from ${route.leg1_price} · {stopsLabel(route.leg1_stops)}
          </span>
          <span className="flex items-center gap-1.5">
            <Plane className="h-3.5 w-3.5 shrink-0" />
            onward {fmt(route.leg2_depart)} · leg 2 ${route.leg2_price} · {stopsLabel(route.leg2_stops)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center text-xs text-primary">view itinerary <ChevronRight className="h-3 w-3" /></span>
          <SavingsChip cmp={route.direct_compare} gatewayCity={city} />
        </div>
      </CardContent>
    </Card>
  );
}

const STAY_MIN = 2;
const STAY_MAX = 7;

function GatewayItinerary({
  route: initialRoute, destCity, searchParams, posts, reprice, onBack,
}: {
  route: GatewayRoute;
  destCity: string;
  searchParams: SearchParams;
  posts?: PostLinkData[];
  reprice: (gatewayIata: string, stayNights: number) => Promise<GatewayRoute | null>;
  onBack: () => void;
}) {
  const [route, setRoute] = useState(initialRoute);
  const [stay, setStay] = useState(3);
  const [repricing, setRepricing] = useState(false);
  const [noFare, setNoFare] = useState(false);
  const firstRender = useRef(true);
  const city = route.gateway_city ?? route.gateway_iata;

  const { user } = useAuth();
  const { toast } = useToast();
  const [routeSaveState, setRouteSaveState] = useState<"idle" | "saving" | "saved">("idle");

  const onSaveRoute = async () => {
    if (routeSaveState !== "idle") return;
    if (!user) {
      toast({ title: "Sign in to save", description: "Save this route to your account." });
      return;
    }
    setRouteSaveState("saving");
    const o = originOf(searchParams);
    const input: RouteSaveInput = {
      label: `${route.leg1_origin} → ${city} → ${destCity}`,
      origin_tier: o.tier,
      origin_value: o.value,
      destination_iata: searchParams.destination.iata_code,
      gateway_iata: route.gateway_iata,
      date_start: searchParams.date_start ?? null,
      date_end: searchParams.date_end ?? null,
      date_mode: searchParams.date_mode ?? null,
      target_date: searchParams.target_date ?? null,
      flex_days: searchParams.flexibility ?? null,
      trip_type: searchParams.trip_type,
      last_seen_price: route.total,
    };
    const { error } = await saveRouteForUser(user.id, input);
    if (error) {
      setRouteSaveState("idle");
      toast({ variant: "destructive", title: "Couldn't save", description: error.message });
      return;
    }
    setRouteSaveState("saved");
    toast({ title: "Route saved", description: "Find it anytime in your account." });
  };

  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    let cancelled = false;
    setRepricing(true);
    setNoFare(false);
    const t = setTimeout(async () => {
      const updated = await reprice(initialRoute.gateway_iata, stay);
      if (cancelled) return;
      if (updated) setRoute(updated);
      else setNoFare(true);
      setRepricing(false);
    }, 450);
    return () => { cancelled = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stay]);

  return (
    <div className="flex flex-col gap-3">
      <button onClick={onBack} className="flex items-center gap-1 self-start text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> back to routes
      </button>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium text-foreground">{route.leg1_origin} → {city} → {destCity}</h2>
          <p className="text-sm text-muted-foreground">Two tickets, one adventure — book each leg below.</p>
        </div>
        {isAccountsEnabled() && (
          <Button variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={() => void onSaveRoute()} disabled={routeSaveState !== "idle"}>
            {routeSaveState === "saving" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : routeSaveState === "saved" ? (
              <BookmarkCheck className="h-4 w-4" />
            ) : (
              <Bookmark className="h-4 w-4" />
            )}
            {routeSaveState === "saved" ? "Saved" : "Save route"}
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="flex flex-col gap-0 p-4">
          <div className="flex items-center justify-between gap-3 py-2">
            <div>
              <p className="text-xs text-primary">leg 1 · recent low</p>
              <p className="font-medium text-foreground">{route.leg1_origin} → {city}</p>
              <p className="text-xs text-muted-foreground">{fmt(route.leg1_depart)} · {stopsLabel(route.leg1_stops)}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm">from ${route.leg1_price}</span>
              <Button asChild size="sm" variant="outline">
                <a href={route.deeplink_leg1} target="_blank" rel="noopener noreferrer">
                  Book leg 1 <ExternalLink className="ml-1 h-3.5 w-3.5" />
                </a>
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-center gap-3 border-t py-2.5">
            <Button type="button" variant="outline" size="icon" className="h-8 w-8"
              disabled={stay <= STAY_MIN || repricing}
              onClick={() => setStay((s) => Math.max(STAY_MIN, s - 1))} aria-label="Fewer nights">
              <Minus className="h-3.5 w-3.5" />
            </Button>
            <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <Moon className="h-3.5 w-3.5" /> {stay} nights in {city}
              {repricing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            </span>
            <Button type="button" variant="outline" size="icon" className="h-8 w-8"
              disabled={stay >= STAY_MAX || repricing}
              onClick={() => setStay((s) => Math.min(STAY_MAX, s + 1))} aria-label="More nights">
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div className="flex items-center justify-between gap-3 border-t py-2">
            <div>
              <p className="text-xs text-primary">leg 2 · live</p>
              <p className="font-medium text-foreground">{city} → {destCity}</p>
              <p className="text-xs text-muted-foreground">{fmt(route.leg2_depart)} · {stopsLabel(route.leg2_stops)}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm">${route.leg2_price}</span>
              <Button asChild size="sm" variant="outline">
                <a href={route.deeplink_leg2} target="_blank" rel="noopener noreferrer">
                  Book leg 2 <ExternalLink className="ml-1 h-3.5 w-3.5" />
                </a>
              </Button>
            </div>
          </div>

          {noFare && (
            <p className="border-t py-2 text-center text-xs text-muted-foreground">
              No onward flight found for a {stay}-night stay — showing your last result. Try another length.
            </p>
          )}

          <div className="flex items-center justify-between border-t pt-3">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Estimated total</span>
              <SavingsChip cmp={route.direct_compare} gatewayCity={city} />
            </div>
            <span className="text-xl font-semibold text-foreground">${route.total}</span>
          </div>
        </CardContent>
      </Card>

      {posts && posts.length > 0 && <PostLink iata={route.gateway_iata} posts={posts} />}

      <p className="text-xs text-muted-foreground">
        Pick how many nights to spend in {city} above ({STAY_MIN}–{STAY_MAX}) — fine-tune exact dates when you book each flight on Aviasales.
      </p>
    </div>
  );
}
