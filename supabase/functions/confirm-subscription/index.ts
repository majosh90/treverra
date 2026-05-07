import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function redirect(url: string): Response {
  return new Response(null, {
    status: 302,
    headers: { ...corsHeaders, Location: url },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const PUBLIC_SITE_URL = (Deno.env.get("PUBLIC_SITE_URL") ?? "").replace(
    /\/+$/,
    "",
  );
  const errorUrl = `${PUBLIC_SITE_URL}/confirm?status=error`;
  const successUrl = `${PUBLIC_SITE_URL}/confirm?status=success`;

  if (!PUBLIC_SITE_URL) {
    console.error("PUBLIC_SITE_URL not configured");
    return new Response("Server misconfigured", { status: 500 });
  }

  try {
    const url = new URL(req.url);
    const token = url.searchParams.get("token")?.trim() ?? "";
    if (!token || token.length < 16 || token.length > 200) {
      return redirect(errorUrl);
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get(
      "SUPABASE_SERVICE_ROLE_KEY",
    )!;
    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const { data: row, error: selErr } = await admin
      .from("subscribers")
      .select("id, confirmed")
      .eq("confirmation_token", token)
      .limit(1)
      .maybeSingle();

    if (selErr) {
      console.error("confirm select error:", selErr);
      return redirect(errorUrl);
    }
    if (!row) {
      return redirect(errorUrl);
    }
    if (row.confirmed) {
      return redirect(successUrl);
    }

    const { error: updErr } = await admin
      .from("subscribers")
      .update({
        confirmed: true,
        confirmed_at: new Date().toISOString(),
        confirmation_token: null,
      })
      .eq("id", row.id);

    if (updErr) {
      console.error("confirm update error:", updErr);
      return redirect(errorUrl);
    }

    return redirect(successUrl);
  } catch (err) {
    console.error("confirm-subscription unexpected:", err);
    return redirect(errorUrl);
  }
});
