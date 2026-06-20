// price-route-alerts — Phase E: E1 (price drops) + E2 (new routes) + E3 (we-found-fares).
// Daily scan of armed saved items: reprice (two-leg core) → drop fire; gateway-set diff vs
// saved_route_baseline → new-route fire; uncovered→covered transition → found-fares fire.
// ONE batched email per user (city-named), deduped + last_seen/baseline/last_covered updates.
// Auth: x-digest-secret == DIGEST_CRON_SECRET (verify_jwt=false). Body: { dryRun, onlyEmail, onlyUserId, limit }
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { repriceItem, getGatewaySet, RepriceInput } from "./reprice.ts";
import { renderAlertEmail, alertSubject, AlertItem, NewRouteItem, FoundFaresItem } from "./email-alert.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-digest-secret" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const FROM = "Treverra <hello@treverra.com>";

function withUtm(base: string, params: Record<string, string>, content: string, term?: string): string {
  const u = new URL(base);
  for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v);
  u.searchParams.set("utm_source", "treverra");
  u.searchParams.set("utm_medium", "email");
  u.searchParams.set("utm_campaign", "price_alert");
  u.searchParams.set("utm_content", content);
  if (term) u.searchParams.set("utm_term", term);
  return u.toString();
}

async function sendEmail(to: string, subject: string, html: string, apiKey: string) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [to], subject, html }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Resend ${res.status}: ${text}`);
  try { return JSON.parse(text); } catch { return { raw: text }; }
}

interface Armed {
  table: "saved_searches" | "saved_destinations";
  id: string; user_id: string; label: string;
  input: RepriceInput;
  lastSeen: number | null; threshold: number | null; lastCovered: boolean | null;
  dest: string; gateway: string | null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
  const RESEND = Deno.env.get("RESEND_API_KEY_2") ?? Deno.env.get("RESEND_API_KEY") ?? "";
  const SITE = (Deno.env.get("PUBLIC_SITE_URL") ?? "https://treverra.com").replace(/\/+$/, "");
  const CRON_SECRET = Deno.env.get("DIGEST_CRON_SECRET") ?? "";
  if (!CRON_SECRET || (req.headers.get("x-digest-secret") ?? "") !== CRON_SECRET) return json({ error: "unauthorized" }, 401);

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* ok */ }
  const dryRun = !!body.dryRun;
  const onlyEmail = typeof body.onlyEmail === "string" ? body.onlyEmail.toLowerCase() : null;
  const onlyUserId = typeof body.onlyUserId === "string" ? body.onlyUserId : null;
  const limit = typeof body.limit === "number" ? body.limit : 50;

  const admin = createClient(SUPABASE_URL, SERVICE);
  const ctx = { supabaseUrl: SUPABASE_URL, anonKey: ANON, liveCapForSearch: 4 };

  const { data: searches } = await admin.from("saved_searches")
    .select("id,user_id,label,origin_tier,origin_value,destination_iata,gateway_iata,date_start,date_end,date_mode,target_date,flex_days,months,last_seen_price,price_threshold,last_covered")
    .eq("alert_enabled", true);
  const { data: dests } = await admin.from("saved_destinations")
    .select("id,user_id,destination_iata,last_seen_price,price_threshold,last_covered")
    .eq("alert_enabled", true);

  const armed: Armed[] = [];
  for (const s of searches ?? []) armed.push({
    table: "saved_searches", id: s.id, user_id: s.user_id, label: s.label ?? `${s.origin_value} → ${s.destination_iata}`,
    lastSeen: s.last_seen_price ?? null, threshold: s.price_threshold ?? null, lastCovered: s.last_covered ?? null, dest: s.destination_iata, gateway: s.gateway_iata ?? null,
    input: { kind: s.gateway_iata ? "route" : "search", originTier: s.origin_tier, originValue: s.origin_value, destinationIata: s.destination_iata, gatewayIata: s.gateway_iata, dateStart: s.date_start, dateEnd: s.date_end, dateMode: s.date_mode, targetDate: s.target_date, flexDays: s.flex_days, months: s.months },
  });
  for (const d of dests ?? []) armed.push({
    table: "saved_destinations", id: d.id, user_id: d.user_id, label: `Gateway ${d.destination_iata}`,
    lastSeen: d.last_seen_price ?? null, threshold: d.price_threshold ?? null, lastCovered: d.last_covered ?? null, dest: d.destination_iata, gateway: null,
    input: { kind: "gateway", originTier: "region", originValue: "north_america", destinationIata: d.destination_iata },
  });
  if (!armed.length) return json({ ok: true, dryRun, totalSent: 0, results: [], note: "no armed items" });

  const uids = [...new Set(armed.map((a) => a.user_id))];
  const { data: profs } = await admin.from("profiles").select("id,email,display_name").in("id", uids);
  const profById = new Map((profs ?? []).map((p) => [p.id, p]));
  const { data: prefs } = await admin.from("user_email_preferences").select("user_id,enabled").eq("flow", "price_alert").in("user_id", uids);
  const disabled = new Set((prefs ?? []).filter((p) => p.enabled === false).map((p) => p.user_id));
  const { data: sent } = await admin.from("sent_notifications").select("user_id,ref").eq("flow", "price_alert").in("user_id", uids);
  const sentSet = new Set((sent ?? []).map((s) => `${s.user_id}:${s.ref}`));
  const armedIds = armed.map((a) => a.id);
  const { data: baselines } = await admin.from("saved_route_baseline").select("saved_row_table,saved_row_id,seen_gateways").in("saved_row_id", armedIds);
  const baseMap = new Map((baselines ?? []).map((b) => [`${b.saved_row_table}:${b.saved_row_id}`, (b.seen_gateways as string[]) ?? []]));

  // city labels for dests + gateways (incl. baseline gateways), one query
  const iataSet = new Set<string>();
  for (const a of armed) { iataSet.add(a.dest); if (a.gateway) iataSet.add(a.gateway); }
  for (const gws of baseMap.values()) for (const g of gws) iataSet.add(g);
  const { data: apRows } = await admin.from("airports").select("iata_code,city").in("iata_code", [...iataSet].length ? [...iataSet] : ["___"]);
  const cityOf = new Map((apRows ?? []).map((a) => [a.iata_code, a.city]));
  const label = (iata: string) => (cityOf.get(iata) ? `${cityOf.get(iata)} (${iata})` : iata);

  const byUser = new Map<string, Armed[]>();
  for (const a of armed) { if (!byUser.has(a.user_id)) byUser.set(a.user_id, []); byUser.get(a.user_id)!.push(a); }

  const results: unknown[] = [];
  let totalSent = 0;
  let processed = 0;

  for (const [uid, items] of byUser) {
    const prof = profById.get(uid);
    if (!prof?.email) { results.push({ user: uid, skipped: "no_email" }); continue; }
    if (onlyUserId && uid !== onlyUserId) continue;
    if (onlyEmail && String(prof.email).toLowerCase() !== onlyEmail) continue;
    if (disabled.has(uid)) { results.push({ email: prof.email, skipped: "price_alert_disabled" }); continue; }

    const priceFired: { a: Armed; total: number; ref: string }[] = [];
    const newFired: { a: Armed; gateway: string; ref: string }[] = [];
    const foundFired: { a: Armed; total: number | null; ref: string }[] = [];
    const seeded: string[] = [];

    for (const a of items) {
      if (processed >= limit) break;
      processed++;

      // (1) reprice (live two-leg) — drives price-drop + found-fares coverage transition
      const r = await repriceItem(a.input, ctx);
      const coveredNow = r.covered && r.total != null;

      // (E3) found-fares: uncovered last run -> covered now
      if (coveredNow && a.lastCovered === false) {
        const ref = `${a.id}:found_fares`;
        if (!sentSet.has(`${uid}:${ref}`)) foundFired.push({ a, total: r.total, ref });
      }
      if (!dryRun) await admin.from(a.table).update({ last_covered: coveredNow }).eq("id", a.id);

      if (coveredNow) {
        const total = r.total as number;
        if (a.lastSeen == null) {
          if (!dryRun) await admin.from(a.table).update({ last_seen_price: total }).eq("id", a.id);
          seeded.push(a.label);
        } else {
          const fires = (a.threshold != null && total <= a.threshold) || (total <= a.lastSeen * 0.9) || (total <= a.lastSeen - 30);
          if (fires) {
            const bucket = Math.floor(total / 10) * 10;
            const ref = `${a.id}:price:${bucket}`;
            if (!sentSet.has(`${uid}:${ref}`)) priceFired.push({ a, total, ref });
          }
        }
      }

      // (E2) new-route: cache-only gateway-set diff — destination-bearing items only
      if (a.input.kind !== "gateway") {
        const current = await getGatewaySet(a.input, ctx);
        if (current.length) {
          const key = `${a.table}:${a.id}`;
          const prev = baseMap.get(key);
          if (prev === undefined) {
            seeded.push(`${a.label} (routes)`);
          } else {
            for (const gw of current) {
              if (prev.includes(gw)) continue;
              const ref = `${a.id}:new_route:${gw}`;
              if (!sentSet.has(`${uid}:${ref}`)) newFired.push({ a, gateway: gw, ref });
            }
          }
          if (!dryRun) await admin.from("saved_route_baseline").upsert({ saved_row_table: a.table, saved_row_id: a.id, seen_gateways: current, updated_at: new Date().toISOString() }, { onConflict: "saved_row_table,saved_row_id" });
        }
      }
    }

    if (!priceFired.length && !newFired.length && !foundFired.length) { results.push({ email: prof.email, fired: 0, newRoutes: 0, foundFares: 0, seeded }); continue; }

    const alertItems: AlertItem[] = priceFired.map(({ a, total }) => {
      const prior = a.lastSeen as number;
      const save = prior - total;
      const pct = Math.round((save / prior) * 1000) / 10;
      return {
        now: total, prior, save, pct,
        routeLine: a.label,
        gatewayLine: a.gateway ? `via ${label(a.gateway)} gateway` : (a.input.kind === "gateway" ? "direct gateway fare" : "cheapest way in"),
        belowTarget: a.threshold != null && total <= a.threshold ? `Below your $${a.threshold} target` : null,
        fareUrl: withUtm(`${SITE}/`, { o_tier: a.input.originTier, o: a.input.originValue, d: a.dest, g: a.gateway ?? "" }, "alert_drop", a.dest),
      };
    });
    const newRouteItems: NewRouteItem[] = newFired.map(({ a, gateway }) => ({
      destLabel: label(a.dest), gateway: label(gateway),
      routeUrl: withUtm(`${SITE}/`, { o_tier: a.input.originTier, o: a.input.originValue, d: a.dest, g: gateway }, "alert_newroute", a.dest),
      guideUrl: null,
    }));
    const foundItems: FoundFaresItem[] = foundFired.map(({ a, total }) => ({
      destLabel: label(a.dest), from: total,
      fareUrl: withUtm(`${SITE}/`, { o_tier: a.input.originTier, o: a.input.originValue, d: a.dest, g: a.gateway ?? "" }, "alert_found", a.dest),
    }));

    if (dryRun) { results.push({ email: prof.email, fired: priceFired.length, newRoutes: newFired.length, foundFares: foundFired.length, seeded, drops: alertItems.map((i) => `${i.routeLine}: $${i.prior}→$${i.now}`), newWays: newRouteItems.map((n) => `${n.destLabel} via ${n.gateway}`), found: foundItems.map((f) => f.destLabel) }); continue; }

    const html = renderAlertEmail({
      displayName: prof.display_name, items: alertItems, newRoutes: newRouteItems, foundFares: foundItems,
      seeAllUrl: withUtm(`${SITE}/account`, {}, "cta_see_fares"),
      manageUrl: withUtm(`${SITE}/account`, {}, "manage_alerts"),
      turnOffUrl: withUtm(`${SITE}/account`, {}, "turn_off_alerts"),
    });
    try {
      const sendRes = RESEND ? await sendEmail(prof.email, alertSubject(alertItems, newRouteItems, foundItems), html, RESEND) : { skipped: "no_resend" };
      const refs = [...priceFired.map((f) => f.ref), ...newFired.map((f) => f.ref), ...foundFired.map((f) => f.ref)];
      await admin.from("sent_notifications").insert(refs.map((ref) => ({ user_id: uid, flow: "price_alert", ref })));
      for (const f of priceFired) await admin.from(f.a.table).update({ last_seen_price: f.total }).eq("id", f.a.id);
      totalSent++;
      results.push({ email: prof.email, fired: priceFired.length, newRoutes: newFired.length, foundFares: foundFired.length, seeded, sent: true, id: (sendRes as any).id });
    } catch (e) {
      results.push({ email: prof.email, fired: priceFired.length, newRoutes: newFired.length, foundFares: foundFired.length, error: String(e) });
    }
  }

  return json({ ok: true, dryRun, totalSent, results });
});
