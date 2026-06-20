// reprice-preview — D2 verification harness (read-only; no sends, no writes).
// Reprices saved_searches + saved_destinations via the shared core and reports
// current two-leg total vs last_seen_price + drop flags. Auth: x-digest-secret.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { repriceItem, RepriceInput } from "./reprice.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-digest-secret" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

function dropFlags(total: number | null, lastSeen: number | null) {
  if (total == null || lastSeen == null) return { drop: false, deltaAbs: null, deltaPct: null };
  const deltaAbs = lastSeen - total;            // positive = cheaper now
  const deltaPct = Math.round((deltaAbs / lastSeen) * 1000) / 10;
  return { drop: deltaAbs > 0, deltaAbs, deltaPct, meetsAlertThreshold: deltaAbs >= 30 || deltaPct >= 10 };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
  const CRON_SECRET = Deno.env.get("DIGEST_CRON_SECRET") ?? "";
  if (!CRON_SECRET || (req.headers.get("x-digest-secret") ?? "") !== CRON_SECRET) return json({ error: "unauthorized" }, 401);

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* ok */ }
  const limit = typeof body.limit === "number" ? body.limit : 12;
  const onlyAlertEnabled = !!body.onlyAlertEnabled;

  const admin = createClient(SUPABASE_URL, SERVICE);
  const ctx = { supabaseUrl: SUPABASE_URL, anonKey: ANON, liveCapForSearch: 4 };

  let ss = admin.from("saved_searches")
    .select("id,label,origin_tier,origin_value,destination_iata,gateway_iata,date_start,date_end,date_mode,target_date,flex_days,months,last_seen_price,alert_enabled");
  if (onlyAlertEnabled) ss = ss.eq("alert_enabled", true);
  const { data: searches } = await ss;
  let sd = admin.from("saved_destinations")
    .select("id,destination_iata,last_seen_price,alert_enabled");
  if (onlyAlertEnabled) sd = sd.eq("alert_enabled", true);
  const { data: dests } = await sd;

  const items: { id: string; label: string; input: RepriceInput; lastSeen: number | null }[] = [];
  for (const s of searches ?? []) {
    items.push({
      id: s.id, label: s.label ?? `${s.origin_value}->${s.destination_iata}`,
      lastSeen: s.last_seen_price ?? null,
      input: {
        kind: s.gateway_iata ? "route" : "search",
        originTier: s.origin_tier, originValue: s.origin_value,
        destinationIata: s.destination_iata, gatewayIata: s.gateway_iata,
        dateStart: s.date_start, dateEnd: s.date_end, dateMode: s.date_mode,
        targetDate: s.target_date, flexDays: s.flex_days, months: s.months,
      },
    });
  }
  // Saved destinations are gateways; origin defaults to north_america region (no per-row origin stored).
  for (const d of dests ?? []) {
    items.push({
      id: d.id, label: `gateway ${d.destination_iata}`,
      lastSeen: d.last_seen_price ?? null,
      input: { kind: "gateway", originTier: "region", originValue: "north_america", destinationIata: d.destination_iata },
    });
  }

  const results = [];
  for (const it of items.slice(0, limit)) {
    const r = await repriceItem(it.input, ctx);
    results.push({ label: it.label, kind: it.input.kind, gateway: r.gateway, total: r.total, baseline: r.baseline, last_seen: it.lastSeen, covered: r.covered, ...dropFlags(r.total, it.lastSeen), error: r.error });
  }
  return json({ ok: true, count: results.length, results });
});
