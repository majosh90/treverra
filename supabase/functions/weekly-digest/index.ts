// weekly-digest — Phase D. §1 price drops (saved routes/searches) · §2 wishlist gateways (gateway-as-star) · §3 new guides. §1/§2 reprice via shared two-leg core. Auth: x-digest-secret (verify_jwt=false).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { repriceItem, RepriceInput } from "./reprice.ts";
import { renderDigestEmail, digestSubject, DigestGuide, DigestDrop, DigestGateway } from "./email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-digest-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const FROM = "Treverra <hello@treverra.com>";
const MAX_CARDS = 5;            // §3 cap (newest guides first); extras roll to next week
const S2_DEST_CAP = 3;         // §2 budget: top-N wishlist destinations per user, priced live
const S2_LIVE_CAP = 3;         // max live leg-2 calls per §2 reprice (keep the weekly run cheap)
const eq = (a: unknown, b: unknown) =>
  String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

function withUtm(base: string, content: string, term?: string): string {
  const u = new URL(base);
  u.searchParams.set("utm_source", "treverra");
  u.searchParams.set("utm_medium", "email");
  u.searchParams.set("utm_campaign", "weekly_digest");
  u.searchParams.set("utm_content", content);
  if (term) u.searchParams.set("utm_term", term);
  return u.toString();
}

interface FareParams {
  oTier?: string | null; o?: string | null; d?: string | null; g?: string | null;
  dm?: string | null; td?: string | null; fx?: number | null; m?: number[] | null;
  tt?: string | null; sn?: number | null;
}
function fareUrl(site: string, p: FareParams, content: string, term?: string): string {
  const u = new URL(`${site}/`);
  if (p.oTier) u.searchParams.set("o_tier", p.oTier);
  if (p.o) u.searchParams.set("o", p.o);
  if (p.d) u.searchParams.set("d", p.d);
  if (p.g) u.searchParams.set("g", p.g);
  if (p.dm) u.searchParams.set("dm", p.dm);
  if (p.td) u.searchParams.set("td", p.td);
  if (p.fx != null) u.searchParams.set("fx", String(p.fx));
  if (p.m && p.m.length) u.searchParams.set("m", p.m.join(","));
  if (p.tt) u.searchParams.set("tt", p.tt);
  if (p.sn != null) u.searchParams.set("sn", String(p.sn));
  u.searchParams.set("utm_source", "treverra");
  u.searchParams.set("utm_medium", "email");
  u.searchParams.set("utm_campaign", "weekly_digest");
  u.searchParams.set("utm_content", content);
  if (term) u.searchParams.set("utm_term", term);
  return u.toString();
}

const MONTH_NAMES = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function dateIntentLabel(dm: string | null, fx: number | null, months: number[] | null, ds: string | null, de: string | null): string {
  if (dm === "flexible" && fx != null) return `flexible ±${fx} days`;
  if (dm === "months" && months && months.length) return `watching ${months.slice().sort((a, b) => a - b).map((m) => MONTH_NAMES[m] ?? m).join("–")}`;
  if (ds && de) return `watching ${ds} – ${de}`;
  return "";
}

function isSundaySixPM(tz: string, now: Date): boolean {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "2-digit", hour12: false }).formatToParts(now);
    const wd = parts.find((p) => p.type === "weekday")?.value;
    let hr = parts.find((p) => p.type === "hour")?.value;
    if (hr === "24") hr = "00";
    return wd === "Sun" && hr === "18";
  } catch {
    return false;
  }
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

const esc = (s: string): string =>
  (s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function groupBy<T extends { user_id: string }>(arr: T[]): Record<string, T[]> {
  const m: Record<string, T[]> = {};
  for (const r of arr ?? []) (m[r.user_id] ||= []).push(r);
  return m;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const RESEND = Deno.env.get("RESEND_API_KEY_2") ?? Deno.env.get("RESEND_API_KEY") ?? "";
  const SITE = (Deno.env.get("PUBLIC_SITE_URL") ?? "https://treverra.com").replace(/\/+$/, "");

  const CRON_SECRET = Deno.env.get("DIGEST_CRON_SECRET") ?? "";
  if (!CRON_SECRET || (req.headers.get("x-digest-secret") ?? "") !== CRON_SECRET) {
    return json({ error: "unauthorized" }, 401);
  }

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* empty body ok */ }
  const dryRun = !!body.dryRun;
  const ignoreSchedule = !!body.ignoreSchedule;
  const onlyEmail = typeof body.onlyEmail === "string" ? body.onlyEmail.toLowerCase() : null;
  const onlyUserId = typeof body.onlyUserId === "string" ? body.onlyUserId : null;
  const envFare = (Deno.env.get("DIGEST_S2_FARE_LINE") ?? "on").toLowerCase() !== "off";
  const showS2Fare = typeof body.s2FareLine === "boolean" ? (body.s2FareLine as boolean) : envFare;

  const admin = createClient(SUPABASE_URL, SERVICE);
  const ctx = { supabaseUrl: SUPABASE_URL, anonKey: ANON, liveCapForSearch: S2_LIVE_CAP };
  const now = new Date();

  const { data: prefs, error: prefErr } = await admin
    .from("user_email_preferences").select("user_id,enabled,frequency")
    .eq("flow", "weekly_digest").eq("enabled", true);
  if (prefErr) return json({ error: "prefs", detail: prefErr.message }, 500);
  let userIds = (prefs ?? []).filter((p) => !p.frequency || p.frequency === "weekly").map((p) => p.user_id);
  if (!userIds.length) return json({ ok: true, dryRun, totalUsers: 0, totalSent: 0, results: [] });

  const { data: profs } = await admin.from("profiles")
    .select("id,email,display_name,home_airport_iata").in("id", userIds);
  let users = (profs ?? []).filter((p) => p.email);
  if (onlyUserId) users = users.filter((u) => u.id === onlyUserId);
  if (onlyEmail) users = users.filter((u) => String(u.email).toLowerCase() === onlyEmail);
  if (!users.length) return json({ ok: true, dryRun, totalUsers: 0, totalSent: 0, results: [] });

  const homeIatas = [...new Set(users.map((u) => u.home_airport_iata).filter(Boolean))] as string[];
  const tzMap: Record<string, string> = {};
  if (homeIatas.length) {
    const { data: aps } = await admin.from("airports").select("iata_code,timezone").in("iata_code", homeIatas);
    for (const a of aps ?? []) tzMap[a.iata_code] = a.timezone;
  }

  const { data: posts } = await admin.from("posts")
    .select("id,slug,title,meta_description,published_at").not("published_at", "is", null);
  const { data: pdest } = await admin.from("post_destinations").select("post_id,iata_code");
  const destIatas = [...new Set((pdest ?? []).map((d) => d.iata_code))];
  const { data: apInfo } = await admin.from("airports").select("iata_code,city,country,metro_code")
    .in("iata_code", destIatas.length ? destIatas : ["___"]);
  const apMap: Record<string, { city: string; country: string; metro_code: string | null }> = {};
  for (const a of apInfo ?? []) apMap[a.iata_code] = a;
  const postById: Record<string, any> = {};
  for (const p of posts ?? []) postById[p.id] = p;
  const postDests: Record<string, { iata: string; city: string | null; country: string | null; metro_code: string | null }[]> = {};
  for (const d of pdest ?? []) {
    const geo = apMap[d.iata_code];
    (postDests[d.post_id] ||= []).push({ iata: d.iata_code, city: geo?.city ?? null, country: geo?.country ?? null, metro_code: geo?.metro_code ?? null });
  }
  const primerByIata: Record<string, { slug: string; title: string }> = {};
  for (const d of pdest ?? []) {
    const post = postById[d.post_id];
    if (!post) continue;
    const cur = primerByIata[d.iata_code];
    if (!cur || String(post.published_at) > String((posts ?? []).find((p) => p.slug === cur.slug)?.published_at ?? "")) {
      primerByIata[d.iata_code] = { slug: post.slug, title: post.title };
    }
  }

  const uids = users.map((u) => u.id);
  const { data: interests } = await admin.from("user_destination_interests")
    .select("user_id,scope,value,city,country,metro_code,months").in("user_id", uids);
  const { data: savedDestFull } = await admin.from("saved_destinations")
    .select("id,user_id,destination_iata,last_seen_price").in("user_id", uids);
  const { data: savedSearchFull } = await admin.from("saved_searches")
    .select("id,user_id,label,origin_tier,origin_value,destination_iata,gateway_iata,date_start,date_end,date_mode,target_date,flex_days,months,trip_type,stay_nights,last_seen_price")
    .in("user_id", uids);
  const { data: sent } = await admin.from("sent_notifications").select("user_id,ref").eq("flow", "weekly_digest").in("user_id", uids);
  const sentSet = new Set((sent ?? []).map((s) => `${s.user_id}:${s.ref}`));
  const intBy = groupBy(interests ?? []);
  const sdBy = groupBy(savedDestFull ?? []);
  const ssBy = groupBy(savedSearchFull ?? []);

  const sdSimpleBy = groupBy((savedDestFull ?? []).map((d) => ({ user_id: d.user_id, destination_iata: d.destination_iata })));
  const ssSimpleBy = groupBy((savedSearchFull ?? []).map((s) => ({ user_id: s.user_id, destination_iata: s.destination_iata, gateway_iata: s.gateway_iata })));

  const { data: cacheRows } = await admin.from("search_cache").select("destination_iata").eq("trip_type", "one_way");
  const cacheDest = [...new Set((cacheRows ?? []).map((r) => r.destination_iata))];
  const { data: cacheGeoRows } = await admin.from("airports").select("iata_code,city,country,metro_code")
    .in("iata_code", cacheDest.length ? cacheDest : ["___"]);
  const cacheGeo = (cacheGeoRows ?? []).map((a) => ({ iata: a.iata_code, city: a.city as string | null, country: a.country as string | null, metro_code: a.metro_code as string | null }));

  const { data: allAir } = await admin.from("airports").select("iata_code,city");
  const cityOf = new Map<string, string | null>((allAir ?? []).map((a) => [a.iata_code, a.city]));
  const gwLabel = (iata: string) => (cityOf.get(iata) ? `${cityOf.get(iata)} (${iata})` : iata);

  function matchReason(postId: string, uid: string): string | null {
    const dests = postDests[postId] ?? [];
    const ints = intBy[uid] ?? [], sds = sdSimpleBy[uid] ?? [], sss = ssSimpleBy[uid] ?? [];
    for (const d of dests) {
      for (const it of ints) {
        if (it.scope === "city" && d.city && it.country && d.country && eq(it.country, d.country) &&
            (it.city ? eq(it.city, d.city) : String(it.value ?? "").toLowerCase().startsWith(String(d.city).toLowerCase())))
          return `${d.city} · on your wishlist`;
        if (it.scope === "country" && d.country && (eq(it.value, d.country) || eq(it.country, d.country)))
          return `${d.country} · on your wishlist`;
      }
      for (const s of sds) if (eq(s.destination_iata, d.iata)) return `${d.city ?? d.iata} · a gateway you saved`;
      for (const s of sss) {
        if (eq(s.destination_iata, d.iata)) return `${d.city ?? d.iata} · a saved search`;
        if (s.gateway_iata && eq(s.gateway_iata, d.iata)) return `${d.city ?? d.iata} · a saved gateway`;
      }
    }
    return null;
  }

  function wishlistDestinations(uid: string): { dest: string; place: string; months: number[] | null }[] {
    const out: { dest: string; place: string; months: number[] | null }[] = [];
    const seen = new Set<string>();
    for (const it of intBy[uid] ?? []) {
      const months = (it.months && (it.months as number[]).length) ? (it.months as number[]) : null;
      const place = it.city || it.country || it.value || "your wishlist";
      let matches: typeof cacheGeo = [];
      if (it.scope === "iata" || it.scope === "airport") {
        const code = String(it.value ?? "").toUpperCase();
        matches = cacheGeo.filter((g) => g.iata === code);
      } else if (it.scope === "city") {
        matches = cacheGeo.filter((g) => g.city && (eq(g.city, it.city) || eq(g.city, it.value)));
      } else if (it.scope === "metro") {
        matches = cacheGeo.filter((g) => g.metro_code && (eq(g.metro_code, it.metro_code) || eq(g.metro_code, it.value)));
      } else if (it.scope === "country") {
        matches = cacheGeo.filter((g) => g.country && (eq(g.country, it.country) || eq(g.country, it.value)));
      }
      for (const m of matches) {
        if (seen.has(m.iata)) continue;
        seen.add(m.iata);
        out.push({ dest: m.iata, place, months });
        if (out.length >= S2_DEST_CAP) return out;
      }
    }
    return out;
  }

  const results: unknown[] = [];
  let totalSent = 0;

  for (const u of users) {
    if (!ignoreSchedule) {
      const tz = (u.home_airport_iata && tzMap[u.home_airport_iata]) || "America/New_York";
      if (!isSundaySixPM(tz, now)) { results.push({ email: u.email, skipped: "outside_send_window", tz }); continue; }
    }

    const drops: DigestDrop[] = [];
    const dropRefs: string[] = [];
    const savedItems: { input: RepriceInput; routeLine: string; intent: string; params: FareParams; lastSeen: number | null; id: string }[] = [];
    for (const s of ssBy[u.id] ?? []) {
      savedItems.push({
        id: s.id,
        input: { kind: s.gateway_iata ? "route" : "search", originTier: s.origin_tier, originValue: s.origin_value, destinationIata: s.destination_iata, gatewayIata: s.gateway_iata, dateStart: s.date_start, dateEnd: s.date_end, dateMode: s.date_mode, targetDate: s.target_date, flexDays: s.flex_days, months: s.months },
        routeLine: s.label || `${s.origin_value} → ${s.destination_iata}`,
        intent: dateIntentLabel(s.date_mode, s.flex_days, s.months, s.date_start, s.date_end),
        params: { oTier: s.origin_tier, o: s.origin_value, d: s.destination_iata, g: s.gateway_iata, dm: s.date_mode, td: s.target_date, fx: s.flex_days, m: s.months, tt: s.trip_type, sn: s.stay_nights },
        lastSeen: s.last_seen_price ?? null,
      });
    }
    for (const d of sdBy[u.id] ?? []) {
      savedItems.push({
        id: d.id,
        input: { kind: "gateway", originTier: "region", originValue: "north_america", destinationIata: d.destination_iata },
        routeLine: gwLabel(d.destination_iata),
        intent: "",
        params: { oTier: "region", o: "north_america", d: d.destination_iata },
        lastSeen: d.last_seen_price ?? null,
      });
    }

    for (const it of savedItems) {
      if (it.lastSeen == null) continue;                 // no anchor → cannot compute a drop
      const r = await repriceItem(it.input, ctx);
      if (!r.covered || r.total == null) continue;
      const total = r.total;
      if (total >= it.lastSeen) continue;                // only drops (current < last_seen)
      const bucket = Math.floor(total / 10) * 10;
      const ref = `digest_pricedrop:${it.id}:${bucket}`;
      if (sentSet.has(`${u.id}:${ref}`)) continue;        // light weekly-repeat dedupe (Q3)
      const save = it.lastSeen - total;
      const pct = Math.round((save / it.lastSeen) * 1000) / 10;
      const gw = r.gateway;
      const gline = it.input.kind === "gateway"
        ? "direct gateway fare"
        : gw
          ? `via <strong>${esc(gwLabel(gw))}</strong> gateway`
          : "cheapest way in";
      const params = { ...it.params, g: gw ?? it.params.g };
      drops.push({
        routeLine: it.routeLine,
        gatewayLine: it.intent ? `${gline} &middot; ${esc(it.intent)}` : gline,
        now: total, prior: it.lastSeen, save, pct,
        fareUrl: fareUrl(SITE, params, "s1_saved_route", it.input.destinationIata),
      });
      dropRefs.push(ref);
    }

    const gateways: DigestGateway[] = [];
    const gatewayRefs: string[] = [];
    const seenGw = new Set<string>();
    for (const w of wishlistDestinations(u.id)) {
      const r = await repriceItem({ kind: "search", originTier: "region", originValue: "north_america", destinationIata: w.dest, dateMode: w.months ? "months" : "any", months: w.months }, ctx);
      if (!r.covered || r.total == null || !r.gateway) continue; // gateway-as-star needs a gateway
      const gw = r.gateway;
      if (seenGw.has(gw)) continue;                       // one card per gateway
      const total = r.total;
      const bucket = Math.floor(total / 10) * 10;
      const ref = `digest_gw:${gw}:${bucket}`;
      if (sentSet.has(`${u.id}:${ref}`)) continue;        // light weekly-repeat dedupe (Q3)
      seenGw.add(gw);
      const primer = primerByIata[gw] ?? null;
      const gwCity = cityOf.get(gw) || gw;
      gateways.push({
        gateway: gwLabel(gw),
        reasonHtml: `Your way in to <strong>${esc(w.place)}</strong>, on your wishlist`,
        blurb: null,
        from: showS2Fare ? total : null,
        fareUrl: fareUrl(SITE, { oTier: "region", o: "north_america", d: w.dest, g: gw, dm: w.months ? "months" : null, m: w.months }, "s2_gateway", gw),
        guideUrl: primer ? withUtm(`${SITE}/blog/${primer.slug}`, "s2_gateway_guide", gw) : null,
        guideLabel: primer ? `Read the ${gwCity} guide` : null,
      });
      gatewayRefs.push(ref);
    }

    const matched: { post: any; reason: string }[] = [];
    for (const post of posts ?? []) {
      if (sentSet.has(`${u.id}:${post.id}`)) continue;
      const reason = matchReason(post.id, u.id);
      if (reason) matched.push({ post, reason });
    }
    matched.sort((a, b) => (String(a.post.published_at) < String(b.post.published_at) ? 1 : -1));
    const shown = matched.slice(0, MAX_CARDS);
    const guides: DigestGuide[] = shown.map((m) => ({
      title: m.post.title,
      excerpt: m.post.meta_description ?? "",
      url: withUtm(`${SITE}/blog/${m.post.slug}`, "s3_guide"),
      reason: m.reason,
    }));

    if (!drops.length && !gateways.length && !guides.length) {
      results.push({ email: u.email, skipped: "all_sections_empty" });
      continue;
    }

    const html = renderDigestEmail({
      displayName: u.display_name,
      drops, gateways, guides,
      openTroveUrl: withUtm(`${SITE}/account`, "cta_open_trove"),
      manageUrl: withUtm(`${SITE}/account`, "manage_prefs"),
      unsubscribeUrl: withUtm(`${SITE}/account`, "unsubscribe"),
    });
    const subject = digestSubject({ drops, gateways, guides });

    if (dryRun) {
      results.push({
        email: u.email, subject,
        drops: drops.map((d) => `${d.routeLine}: $${d.prior}→$${d.now} (save $${d.save})`),
        gateways: gateways.map((g) => `${g.gateway} → ${g.reasonHtml.replace(/<[^>]+>/g, "")}${g.from != null ? ` (from $${g.from})` : ""}`),
        guides: guides.map((g) => g.title),
      });
      continue;
    }
    if (!RESEND) { results.push({ email: u.email, error: "RESEND key not set" }); continue; }
    try {
      const r = await sendEmail(u.email, subject, html, RESEND);
      const rows = [
        ...shown.map((m) => ({ user_id: u.id, flow: "weekly_digest", ref: m.post.id })),
        ...dropRefs.map((ref) => ({ user_id: u.id, flow: "weekly_digest", ref })),
        ...gatewayRefs.map((ref) => ({ user_id: u.id, flow: "weekly_digest", ref })),
      ];
      if (rows.length) await admin.from("sent_notifications").insert(rows);
      totalSent++;
      results.push({ email: u.email, sent: true, id: r.id, drops: drops.length, gateways: gateways.length, guides: guides.length });
    } catch (e) {
      results.push({ email: u.email, error: String(e), drops: drops.length, gateways: gateways.length, guides: guides.length });
    }
  }

  return json({ ok: true, dryRun, totalUsers: users.length, totalSent, results });
});
