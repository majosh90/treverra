// D2 shared re-pricing core (co-located for now; canonical home: functions/_shared).
// The monitored total is the TWO-LEG total = leg1 (origin->gateway, cached) + leg2
// (gateway->destination, priced LIVE), computed by the canonical `search-gateways`
// function — so the price we monitor/email always equals the price the site shows.
// Cache holds only direct origin->destination fares; leg2 is never cached (hence live).

export type SavedKind = "search" | "route" | "gateway";

export interface RepriceInput {
  kind: SavedKind;
  originTier: string;
  originValue: string;
  destinationIata: string;       // search/route: final destination; gateway: the gateway IATA
  gatewayIata?: string | null;   // route: pin this gateway
  dateStart?: string | null;
  dateEnd?: string | null;
  dateMode?: string | null;
  targetDate?: string | null;
  flexDays?: number | null;
  months?: number[] | null;
}

export interface RepriceResult {
  covered: boolean;
  total: number | null;
  gateway: string | null;
  leg1: number | null;
  leg2: number | null;
  leg2Source: string | null;
  baseline: number | null;       // direct origin->destination fare
  error?: string;
}

export interface RepriceCtx {
  supabaseUrl: string;
  anonKey: string;
  liveCapForSearch?: number;     // max gateways to live-price for an any-gateway search
}

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const t = Date.UTC(y, m - 1, d) + days * 86_400_000;
  const dt = new Date(t);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

// Resolve the watch window from the saved item's date intent.
export function resolveWindow(i: RepriceInput): { start?: string; end?: string } {
  if (i.dateStart && i.dateEnd) return { start: i.dateStart, end: i.dateEnd };
  if (i.dateMode === "flexible" && i.targetDate) {
    const f = i.flexDays ?? 7;
    return { start: addDays(i.targetDate, -f), end: addDays(i.targetDate, f) };
  }
  if (i.dateMode === "months" && i.months && i.months.length) {
    const now = new Date();
    const month = Math.min(...i.months);
    let year = now.getUTCFullYear();
    if (month < now.getUTCMonth() + 1) year += 1;
    const start = `${year}-${String(month).padStart(2, "0")}-01`;
    return { start, end: addDays(start, 14) };
  }
  return {}; // any / unknown -> let the RPC use its default window
}

async function callGateways(ctx: RepriceCtx, body: Record<string, unknown>): Promise<any> {
  const res = await fetch(`${ctx.supabaseUrl}/functions/v1/search-gateways`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: ctx.anonKey,
      Authorization: `Bearer ${ctx.anonKey}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`search-gateways ${res.status}: ${await res.text()}`);
  return await res.json();
}

export async function repriceItem(i: RepriceInput, ctx: RepriceCtx): Promise<RepriceResult> {
  const empty: RepriceResult = { covered: false, total: null, gateway: null, leg1: null, leg2: null, leg2Source: null, baseline: null };
  try {
    const w = resolveWindow(i);
    const base: Record<string, unknown> = { origin_filter: { tier: i.originTier, value: i.originValue } };
    if (w.start && w.end) { base.date_start = w.start; base.date_end = w.end; }

    // Saved gateway: the cached direct origin->gateway fare (gateway IS a cached destination).
    if (i.kind === "gateway") {
      const d = await callGateways(ctx, { ...base, destination: i.destinationIata });
      const baseline = d.baseline ?? null;
      return { ...empty, covered: baseline != null, total: baseline, baseline };
    }

    // Saved route: the specific two-leg total via the pinned gateway (leg2 live).
    if (i.kind === "route" && i.gatewayIata) {
      const d = await callGateways(ctx, { ...base, destination: i.destinationIata, live_gateways: [i.gatewayIata] });
      const baseline = d.baseline ?? null;
      const route = (d.routes ?? []).find((r: any) => r.gateway_iata === i.gatewayIata) ?? null;
      if (route) return { covered: true, total: route.total, gateway: route.gateway_iata, leg1: route.leg1_price, leg2: route.leg2_price, leg2Source: route.leg2_source, baseline };
      return { ...empty, baseline, covered: baseline != null, total: baseline };
    }

    // Saved search (any gateway): cheapest way in = min(direct baseline, two-leg totals).
    const init = await callGateways(ctx, { ...base, destination: i.destinationIata });
    const baseline = init.baseline ?? null;
    let routes = init.routes ?? [];
    const needs = (init.needs_live ?? []).slice(0, ctx.liveCapForSearch ?? 6);
    if (needs.length) {
      const live = await callGateways(ctx, { ...base, destination: i.destinationIata, live_gateways: needs });
      routes = [...routes, ...(live.routes ?? [])];
    }
    const cands: { total: number; gateway: string | null; leg1: number | null; leg2: number | null; src: string | null }[] = [];
    for (const r of routes) cands.push({ total: r.total, gateway: r.gateway_iata, leg1: r.leg1_price, leg2: r.leg2_price, src: r.leg2_source });
    if (baseline != null) cands.push({ total: baseline, gateway: null, leg1: baseline, leg2: 0, src: "direct" });
    if (!cands.length) return { ...empty, baseline };
    cands.sort((a, b) => a.total - b.total);
    const best = cands[0];
    return { covered: true, total: best.total, gateway: best.gateway, leg1: best.leg1, leg2: best.leg2, leg2Source: best.src, baseline };
  } catch (e) {
    return { ...empty, error: String(e) };
  }
}

// E2 new-route support: cache-only list of gateways currently serving a destination
// (union of cached routes + needs_live). No live leg-2 calls. Empty for saved gateways.
export async function getGatewaySet(i: RepriceInput, ctx: RepriceCtx): Promise<string[]> {
  if (i.kind === "gateway") return [];
  try {
    const w = resolveWindow(i);
    const base: Record<string, unknown> = { origin_filter: { tier: i.originTier, value: i.originValue }, destination: i.destinationIata };
    if (w.start && w.end) { base.date_start = w.start; base.date_end = w.end; }
    const d = await callGateways(ctx, base);
    const set = new Set<string>();
    for (const r of d.routes ?? []) if (r.gateway_iata) set.add(r.gateway_iata as string);
    for (const g of d.needs_live ?? []) if (typeof g === "string") set.add(g);
    return [...set].sort();
  } catch {
    return [];
  }
}
