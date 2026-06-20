// weekly-digest — Phase D / D1 (content section only: "New in the trove").
// Scans published posts → matches each signed-in user via interests (country/city) +
// saved gateways/searches → assembles ONE branded email (approved kit) → sends via Resend API.
// Price sections (1 & 2) land in D3 once the shared re-pricing core + search-deeplink ship.
//
// Auth: custom — requires header x-digest-secret == DIGEST_CRON_SECRET (verify_jwt=false).
// Body (all optional): { dryRun, ignoreSchedule, onlyEmail, onlyUserId }
//   dryRun         — compute matches, send nothing, write nothing; return summary
//   ignoreSchedule — bypass the Sunday-18:00-local gate (testing)
//   onlyEmail / onlyUserId — restrict to one recipient (testing)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { renderDigestEmail, digestSubject, DigestGuide } from "./email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const FROM = "Treverra <hello@treverra.com>";
const MAX_CARDS = 5; // cap guides per digest (newest first); unsent extras roll to next week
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
  const RESEND = Deno.env.get("RESEND_API_KEY_2") ?? Deno.env.get("RESEND_API_KEY") ?? "";
  const SITE = (Deno.env.get("PUBLIC_SITE_URL") ?? "https://treverra.com").replace(/\/+$/, "");

  // custom auth: dedicated invocation secret (cron sends x-digest-secret)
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

  const admin = createClient(SUPABASE_URL, SERVICE);
  const now = new Date();

  // 1) eligible users: weekly_digest enabled + (frequency weekly|null)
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

  // tz map for home airports
  const homeIatas = [...new Set(users.map((u) => u.home_airport_iata).filter(Boolean))] as string[];
  const tzMap: Record<string, string> = {};
  if (homeIatas.length) {
    const { data: aps } = await admin.from("airports").select("iata_code,timezone").in("iata_code", homeIatas);
    for (const a of aps ?? []) tzMap[a.iata_code] = a.timezone;
  }

  // 2) published posts + destinations + airport geo
  const { data: posts } = await admin.from("posts")
    .select("id,slug,title,meta_description,published_at").not("published_at", "is", null);
  const { data: pdest } = await admin.from("post_destinations").select("post_id,iata_code");
  const destIatas = [...new Set((pdest ?? []).map((d) => d.iata_code))];
  const { data: apInfo } = await admin.from("airports").select("iata_code,city,country,metro_code")
    .in("iata_code", destIatas.length ? destIatas : ["___"]);
  const apMap: Record<string, { city: string; country: string; metro_code: string | null }> = {};
  for (const a of apInfo ?? []) apMap[a.iata_code] = a;
  const postDests: Record<string, { iata: string; city: string | null; country: string | null; metro_code: string | null }[]> = {};
  for (const d of pdest ?? []) {
    const geo = apMap[d.iata_code];
    (postDests[d.post_id] ||= []).push({ iata: d.iata_code, city: geo?.city ?? null, country: geo?.country ?? null, metro_code: geo?.metro_code ?? null });
  }

  // 3) per-user signals
  const uids = users.map((u) => u.id);
  const { data: interests } = await admin.from("user_destination_interests")
    .select("user_id,scope,value,city,country,metro_code").in("user_id", uids);
  const { data: savedDest } = await admin.from("saved_destinations").select("user_id,destination_iata").in("user_id", uids);
  const { data: savedSearch } = await admin.from("saved_searches").select("user_id,destination_iata,gateway_iata").in("user_id", uids);
  const { data: sent } = await admin.from("sent_notifications").select("user_id,ref").eq("flow", "weekly_digest").in("user_id", uids);
  const sentSet = new Set((sent ?? []).map((s) => `${s.user_id}:${s.ref}`));
  const intBy = groupBy(interests ?? []);
  const sdBy = groupBy(savedDest ?? []);
  const ssBy = groupBy(savedSearch ?? []);

  function matchReason(postId: string, uid: string): string | null {
    const dests = postDests[postId] ?? [];
    const ints = intBy[uid] ?? [], sds = sdBy[uid] ?? [], sss = ssBy[uid] ?? [];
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

  const results: unknown[] = [];
  let totalSent = 0;

  for (const u of users) {
    if (!ignoreSchedule) {
      const tz = (u.home_airport_iata && tzMap[u.home_airport_iata]) || "America/New_York";
      if (!isSundaySixPM(tz, now)) { results.push({ email: u.email, skipped: "outside_send_window", tz }); continue; }
    }
    const matched: { post: any; reason: string }[] = [];
    for (const post of posts ?? []) {
      if (sentSet.has(`${u.id}:${post.id}`)) continue;
      const reason = matchReason(post.id, u.id);
      if (reason) matched.push({ post, reason });
    }
    if (!matched.length) { results.push({ email: u.email, matched: 0, skipped: "no_new_posts" }); continue; }
    matched.sort((a, b) => (String(a.post.published_at) < String(b.post.published_at) ? 1 : -1));
    const shown = matched.slice(0, MAX_CARDS); // cap newest N; extras roll into next week

    const guides: DigestGuide[] = shown.map((m) => ({
      title: m.post.title,
      excerpt: m.post.meta_description ?? "",
      url: withUtm(`${SITE}/blog/${m.post.slug}`, "s3_guide"),
      reason: m.reason,
    }));
    const html = renderDigestEmail({
      displayName: u.display_name,
      guides,
      openTroveUrl: withUtm(`${SITE}/account`, "cta_open_trove"),
      manageUrl: withUtm(`${SITE}/account`, "manage_prefs"),
      unsubscribeUrl: withUtm(`${SITE}/account`, "unsubscribe"),
    });
    const subject = digestSubject(guides);

    if (dryRun) { results.push({ email: u.email, matched: matched.length, shown: guides.length, titles: guides.map((g) => g.title), subject }); continue; }
    if (!RESEND) { results.push({ email: u.email, matched: guides.length, error: "RESEND key not set" }); continue; }
    try {
      const r = await sendEmail(u.email, subject, html, RESEND);
      await admin.from("sent_notifications").insert(shown.map((m) => ({ user_id: u.id, flow: "weekly_digest", ref: m.post.id })));
      totalSent++;
      results.push({ email: u.email, matched: matched.length, shown: guides.length, sent: true, id: r.id });
    } catch (e) {
      results.push({ email: u.email, matched: guides.length, error: String(e) });
    }
  }

  return json({ ok: true, dryRun, totalUsers: users.length, totalSent, results });
});
