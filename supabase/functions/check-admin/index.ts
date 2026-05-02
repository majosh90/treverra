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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) {
      return json({ isAdmin: false, email: null });
    }
    const token = authHeader.slice("Bearer ".length).trim();
    if (!token) {
      return json({ isAdmin: false, email: null });
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get(
      "SUPABASE_SERVICE_ROLE_KEY",
    )!;

    // Verify the JWT via the user-scoped client.
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });

    const { data: claimsData, error: claimsError } =
      await userClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return json({ isAdmin: false, email: null });
    }

    const email = (claimsData.claims as { email?: string }).email ?? null;
    if (!email) {
      return json({ isAdmin: false, email: null });
    }

    // Service-role client bypasses RLS to read admin_emails.
    const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const { data: rows, error: queryError } = await adminClient
      .from("admin_emails")
      .select("email")
      .ilike("email", email)
      .limit(1);

    if (queryError) {
      console.error("check-admin query error:", queryError);
      return json({ isAdmin: false, email });
    }

    return json({ isAdmin: (rows?.length ?? 0) > 0, email });
  } catch (err) {
    console.error("check-admin unexpected error:", err);
    return json({ isAdmin: false, email: null });
  }
});
