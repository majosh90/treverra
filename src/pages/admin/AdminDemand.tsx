import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Loader2, Check, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { MONTHS } from "@/lib/accounts/interests";

interface SearchedRow { destination_iata: string; searches: number; cached: boolean; }
interface WishRow { scope: string; value: string; followers: number; }
interface MonthRow { month: number; n: number; }
interface GatewayRow { gateway_iata: string; saves: number; }
interface RouteRow { gateway_iata: string; destination_iata: string; n: number; }
interface GapRow { destination_iata: string; demand: number; cached_fresh: boolean; last_cached: string | null; }

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-card p-5">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export default function AdminDemand() {
  const [loading, setLoading] = useState(true);
  const [searched, setSearched] = useState<SearchedRow[]>([]);
  const [wishlist, setWishlist] = useState<WishRow[]>([]);
  const [months, setMonths] = useState<MonthRow[]>([]);
  const [gateways, setGateways] = useState<GatewayRow[]>([]);
  const [routes, setRoutes] = useState<RouteRow[]>([]);
  const [cacheGaps, setCacheGaps] = useState<GapRow[]>([]);
  const [labels, setLabels] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    let ignore = false;
    (async () => {
      const [s, w, m, g, r, gp] = await Promise.all([
        supabase.rpc("demand_searched_destinations"),
        supabase.rpc("demand_wishlist"),
        supabase.rpc("demand_months"),
        supabase.rpc("demand_saved_gateways"),
        supabase.rpc("demand_saved_routes"),
        supabase.rpc("demand_cache_gaps"),
      ]);
      if (ignore) return;
      const sr = (s.data ?? []) as SearchedRow[];
      const gr = (g.data ?? []) as GatewayRow[];
      const rr = (r.data ?? []) as RouteRow[];
      const gaps2 = (gp.data ?? []) as GapRow[];
      setSearched(sr);
      setWishlist((w.data ?? []) as WishRow[]);
      setMonths((m.data ?? []) as MonthRow[]);
      setGateways(gr);
      setRoutes(rr);
      setCacheGaps(gaps2);

      const codes = new Set<string>();
      sr.forEach((x) => codes.add(x.destination_iata));
      gr.forEach((x) => codes.add(x.gateway_iata));
      rr.forEach((x) => { codes.add(x.gateway_iata); codes.add(x.destination_iata); });
      gaps2.forEach((x) => codes.add(x.destination_iata));
      if (codes.size > 0) {
        const { data: airports } = await supabase.from("airports").select("iata_code, city").in("iata_code", [...codes]);
        if (!ignore) {
          const map = new Map<string, string>();
          for (const a of airports ?? []) map.set(a.iata_code, `${a.city} (${a.iata_code})`);
          setLabels(map);
        }
      }
      setLoading(false);
    })();
    return () => { ignore = true; };
  }, []);

  const lbl = (iata: string) => labels.get(iata) ?? iata;
  const monthLabel = (n: number) => MONTHS.find((x) => x.value === n)?.short ?? String(n);
  const maxMonth = Math.max(1, ...months.map((m) => m.n));
  const gaps = searched.filter((s) => !s.cached);

  return (
    <AdminLayout>
      <Helmet><title>Demand — Treverra Admin</title></Helmet>
      <div className="mx-auto w-full max-w-4xl px-4 py-8 space-y-5">
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Demand</h1>
          <p className="text-sm text-muted-foreground">
            What signed-in and anonymous users are after — to steer what we write next and which corridors to warm. Aggregates only, no personal data.
          </p>
        </header>

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading demand…</div>
        ) : (
          <div className="space-y-5">
            <Card title="Most searched destinations" subtitle="From every search run. The gap flag = demand with no warmed cache yet.">
              {searched.length === 0 ? <p className="text-sm text-muted-foreground">No searches logged yet.</p> : (
                <ul className="divide-y divide-border">
                  {searched.slice(0, 25).map((s) => (
                    <li key={s.destination_iata} className="flex items-center justify-between py-2 text-sm">
                      <span className="text-foreground">{lbl(s.destination_iata)}</span>
                      <span className="flex items-center gap-3">
                        <span className="text-muted-foreground">{s.searches}</span>
                        {s.cached ? (
                          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Check className="h-3.5 w-3.5" /> cached</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-primary"><AlertTriangle className="h-3.5 w-3.5" /> gap</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {gaps.length > 0 && (
                <p className="mt-3 text-xs text-muted-foreground">{gaps.length} searched destination{gaps.length === 1 ? "" : "s"} with no cache — candidates for demand-driven enrichment.</p>
              )}
            </Card>

            <Card title="Cache gaps" subtitle="Destinations in demand (searches + saved items) with no fresh cache — the enrichment queue.">
              {cacheGaps.filter((x) => !x.cached_fresh).length === 0 ? (
                <p className="text-sm text-muted-foreground">No gaps — everything in demand is freshly cached.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {cacheGaps.filter((x) => !x.cached_fresh).slice(0, 25).map((x) => (
                    <li key={x.destination_iata} className="flex items-center justify-between py-2 text-sm">
                      <span className="text-foreground">{lbl(x.destination_iata)}</span>
                      <span className="flex items-center gap-3">
                        <span className="text-muted-foreground">demand {x.demand}</span>
                        <span className="inline-flex items-center gap-1 text-xs text-primary"><AlertTriangle className="h-3.5 w-3.5" /> warm</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="Wishlisted destinations" subtitle="Countries and cities users follow — the editorial backlog, ranked by demand.">
              {wishlist.length === 0 ? <p className="text-sm text-muted-foreground">No wishlist entries yet.</p> : (
                <ul className="divide-y divide-border">
                  {wishlist.slice(0, 25).map((w) => (
                    <li key={`${w.scope}:${w.value}`} className="flex items-center justify-between py-2 text-sm">
                      <span className="text-foreground">{w.value} <span className="text-xs text-muted-foreground">· {w.scope}</span></span>
                      <span className="text-muted-foreground">{w.followers}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="When people want to travel" subtitle="Across all wishlist months — informs cache date windows.">
              {months.length === 0 ? <p className="text-sm text-muted-foreground">No month preferences yet.</p> : (
                <div className="space-y-1.5">
                  {months.map((m) => (
                    <div key={m.month} className="flex items-center gap-3 text-sm">
                      <span className="w-10 shrink-0 text-muted-foreground">{monthLabel(m.month)}</span>
                      <div className="h-3 flex-1 rounded bg-muted">
                        <div className="h-3 rounded bg-primary" style={{ width: `${(m.n / maxMonth) * 100}%` }} />
                      </div>
                      <span className="w-6 shrink-0 text-right text-xs text-muted-foreground">{m.n}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <div className="grid gap-5 sm:grid-cols-2">
              <Card title="Saved gateways" subtitle="Bookmarked gateway cities.">
                {gateways.length === 0 ? <p className="text-sm text-muted-foreground">None yet.</p> : (
                  <ul className="divide-y divide-border">
                    {gateways.slice(0, 15).map((g) => (
                      <li key={g.gateway_iata} className="flex items-center justify-between py-2 text-sm">
                        <span className="text-foreground">{lbl(g.gateway_iata)}</span>
                        <span className="text-muted-foreground">{g.saves}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card title="Saved routes" subtitle="Gateway → destination pairs users kept.">
                {routes.length === 0 ? <p className="text-sm text-muted-foreground">None yet.</p> : (
                  <ul className="divide-y divide-border">
                    {routes.slice(0, 15).map((r) => (
                      <li key={`${r.gateway_iata}:${r.destination_iata}`} className="flex items-center justify-between py-2 text-sm">
                        <span className="text-foreground">{lbl(r.gateway_iata)} → {lbl(r.destination_iata)}</span>
                        <span className="text-muted-foreground">{r.n}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
