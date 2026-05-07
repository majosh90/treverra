import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

// In-memory IP rate limiter: 5 requests per 60s window
const rateBuckets = new Map<string, number[]>();
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 5;

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const arr = (rateBuckets.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (arr.length >= MAX_REQUESTS) {
    rateBuckets.set(ip, arr);
    return true;
  }
  arr.push(now);
  rateBuckets.set(ip, arr);
  return false;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FROM_ADDRESS = "Treverra <onboarding@resend.dev>";

function buildEmailHtml(confirmUrl: string): string {
  return `<!doctype html><html><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;line-height:1.6;color:#1a1a1a;max-width:560px;margin:0 auto;padding:24px;">
  <p>Hi,</p>
  <p>Click the link below to confirm your subscription. We'll send you the occasional note about gateway cities, flight tactics, and travel inspiration.</p>
  <p style="margin:32px 0;">
    <a href="${confirmUrl}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600;">Confirm subscription</a>
  </p>
  <p style="color:#64748b;font-size:14px;">Or copy this link into your browser:<br/><a href="${confirmUrl}" style="color:#64748b;word-break:break-all;">${confirmUrl}</a></p>
  <p>If you didn't sign up, you can ignore this email.</p>
  <p>— Treverra</p>
</body></html>`;
}

async function sendConfirmationEmail(
  to: string,
  confirmUrl: string,
): Promise<void> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY_1");
  if (!LOVABLE_API_KEY || !RESEND_API_KEY) {
    throw new Error("Missing email gateway credentials");
  }
  const res = await fetch("https://connector-gateway.lovable.dev/resend/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "X-Connection-Api-Key": RESEND_API_KEY,
    },
    body: JSON.stringify({
      from: FROM_ADDRESS,
      to: [to],
      subject: "Confirm your Treverra subscription",
      html: buildEmailHtml(confirmUrl),
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    console.error("Resend send failed:", res.status, text);
    throw new Error("Email send failed");
  } else {
    await res.text();
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("cf-connecting-ip") ||
      "unknown";
    if (rateLimited(ip)) {
      return json({ error: "Too many requests. Try again shortly." }, 429);
    }

    let body: { email?: unknown; source_post_slug?: unknown; company?: unknown };
    try {
      body = await req.json();
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }

    // Honeypot — silently succeed for bots
    if (typeof body.company === "string" && body.company.trim() !== "") {
      return json({ ok: true });
    }

    const rawEmail = typeof body.email === "string" ? body.email.trim() : "";
    const email = rawEmail.toLowerCase();
    if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
      return json({ error: "Please enter a valid email address." }, 400);
    }

    const sourceSlug =
      typeof body.source_post_slug === "string" &&
      body.source_post_slug.length > 0 &&
      body.source_post_slug.length <= 200
        ? body.source_post_slug
        : null;

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get(
      "SUPABASE_SERVICE_ROLE_KEY",
    )!;
    const PUBLIC_SITE_URL = (Deno.env.get("PUBLIC_SITE_URL") ?? "").replace(
      /\/+$/,
      "",
    );
    if (!PUBLIC_SITE_URL) {
      console.error("PUBLIC_SITE_URL not configured");
      return json({ error: "Server misconfigured." }, 500);
    }

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Look up existing subscriber (case-insensitive)
    const { data: existing, error: selErr } = await admin
      .from("subscribers")
      .select("id, email, confirmed, confirmation_token")
      .ilike("email", email)
      .limit(1)
      .maybeSingle();

    if (selErr) {
      console.error("subscribers select error:", selErr);
      return json({ error: "Server error." }, 500);
    }

    // Already confirmed → silent success (don't leak existence)
    if (existing?.confirmed) {
      return json({ ok: true });
    }

    const token = crypto.randomUUID() + crypto.randomUUID().replace(/-/g, "");

    if (existing) {
      const { error: updErr } = await admin
        .from("subscribers")
        .update({
          confirmation_token: token,
          source_post_slug: sourceSlug ?? undefined,
        })
        .eq("id", existing.id);
      if (updErr) {
        console.error("subscribers update error:", updErr);
        return json({ error: "Server error." }, 500);
      }
    } else {
      const { error: insErr } = await admin.from("subscribers").insert({
        email,
        confirmation_token: token,
        source_post_slug: sourceSlug,
        confirmed: false,
      });
      if (insErr) {
        console.error("subscribers insert error:", insErr);
        return json({ error: "Server error." }, 500);
      }
    }

    const confirmUrl = `${SUPABASE_URL}/functions/v1/confirm-subscription?token=${encodeURIComponent(token)}`;

    try {
      await sendConfirmationEmail(email, confirmUrl);
    } catch (err) {
      console.error("send email failed:", err);
      return json(
        { error: "We couldn't send the confirmation email. Please try again." },
        502,
      );
    }

    return json({ ok: true });
  } catch (err) {
    console.error("subscribe-newsletter unexpected:", err);
    return json({ error: "Server error." }, 500);
  }
});
