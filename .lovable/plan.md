# Diagnosis

Confirmed. The Edge Function logs show:

```
Resend send failed: 401 {"type":"unauthorized","message":"Credential not found","props":{"source":"connectors_gateway"}}
```

The `subscribe-newsletter` function calls the Lovable connector gateway with:
- `Authorization: Bearer ${LOVABLE_API_KEY}` — present (auto-injected)
- `X-Connection-Api-Key: ${RESEND_API_KEY}` — **missing**

No Resend connection is linked to this project, so `RESEND_API_KEY` is not in the env. The workspace has one existing Resend connection ("RevenueHQ Resend"), but you want a separate Treverra-owned one.

# Plan

## Step 1: Create a new Resend account/API key (you do this)
1. Go to https://resend.com and sign up (or log in to an existing Treverra-owned account).
2. Navigate to **API Keys** → **Create API Key**.
3. Name it something like `Treverra Lovable` and give it **Full access** (or at minimum `emails.send`).
4. Copy the `re_...` key — you'll paste it in Step 2.

No DNS / domain verification needed yet for v1 — we're sending from `onboarding@resend.dev`. Domain verification happens pre-launch.

## Step 2: Link a new Resend connection to this project (I trigger the picker)
I'll call the connector setup tool with `connector_id: resend`. Lovable opens a connection picker that lists existing Resend connections in your workspace **plus an "Add new connection" option**. You:
1. Choose **Add new / Create new connection**.
2. Name it (e.g. `Treverra Resend`).
3. Paste the `re_...` API key from Step 1.
4. Confirm.

Once saved, the new connection is linked to Treverra and `RESEND_API_KEY` + `LOVABLE_API_KEY` become available as env vars in all Edge Functions on this project. The "RevenueHQ Resend" connection is untouched and remains on its own project.

No code change required — `subscribe-newsletter` already reads both env vars and uses the correct gateway URL.

## Step 3: Verify
After linking:
1. From `/blog/[any-post]`, submit your email through the subscribe form.
2. Check `subscribe-newsletter` logs — expect a 200 from the gateway, no "Credential not found" error.
3. Confirm the confirmation email arrives (sender: `Treverra <onboarding@resend.dev>`).
4. Click the link → lands on `/confirm?status=success` → row in `subscribers` flips `confirmed=true`.

## Step 4 (deferred, pre-launch only)
Verify `treverra.com` in the new Resend dashboard, then update `FROM_ADDRESS` in `supabase/functions/subscribe-newsletter/index.ts`. Out of scope now.
