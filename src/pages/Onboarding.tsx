import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Loader2, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/button";
import { PlaceAutocomplete, type PlaceSelection } from "@/components/PlaceAutocomplete";
import { ToggleChip } from "@/components/accounts/ToggleChip";
import { useToast } from "@/hooks/use-toast";
import { TRAVEL_INTERESTS, MONTHS, HOME_AIRPORT_KEY, monthShort } from "@/lib/accounts/interests";

function loadStoredHomeCity(): PlaceSelection | null {
  try {
    const raw = localStorage.getItem(HOME_AIRPORT_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (p && typeof p.city === "string" && typeof p.country === "string") {
      return { kind: "city", city: p.city, country: p.country, metro_code: null, label: `${p.city}, ${p.country}` };
    }
  } catch {
    /* ignore */
  }
  return null;
}

interface AddedWish { label: string; months: number[]; }

export default function Onboarding() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(true);
  const [saving, setSaving] = useState(false);
  const [home, setHome] = useState<PlaceSelection | null>(null);
  const [interests, setInterests] = useState<Set<string>>(new Set());

  // Wishlist: each add persists immediately and is listed (so multiple are easy to add).
  const [wishes, setWishes] = useState<AddedWish[]>([]);
  const [wishPlace, setWishPlace] = useState<PlaceSelection | null>(null);
  const [wishMonths, setWishMonths] = useState<Set<number>>(new Set());
  const [addingWish, setAddingWish] = useState(false);

  useEffect(() => {
    if (!user) return;
    let ignore = false;
    supabase.from("profiles").select("onboarded_at").eq("id", user.id).maybeSingle().then(({ data }) => {
      if (ignore) return;
      if (data?.onboarded_at) { navigate("/account", { replace: true }); return; }
      setHome(loadStoredHomeCity());
      setChecking(false);
    });
    return () => { ignore = true; };
  }, [user, navigate]);

  const toggleInterest = (val: string) =>
    setInterests((s) => { const n = new Set(s); if (n.has(val)) n.delete(val); else n.add(val); return n; });
  const toggleMonth = (val: number) =>
    setWishMonths((s) => { const n = new Set(s); if (n.has(val)) n.delete(val); else n.add(val); return n; });

  const addWish = async () => {
    if (!user || !wishPlace) return;
    setAddingWish(true);
    const months = [...wishMonths].sort((a, b) => a - b);
    const { error } = await supabase.from("user_destination_interests").upsert(
      {
        user_id: user.id,
        scope: wishPlace.kind,
        value: wishPlace.label,
        country: wishPlace.country,
        city: wishPlace.city,
        metro_code: wishPlace.metro_code,
        months,
      },
      { onConflict: "user_id,scope,value" },
    );
    if (error) {
      toast({ variant: "destructive", title: "Couldn't add that", description: error.message });
    } else {
      setWishes((w) => [...w.filter((x) => x.label !== wishPlace.label), { label: wishPlace.label, months }]);
      setWishPlace(null);
      setWishMonths(new Set());
    }
    setAddingWish(false);
  };

  const removeWish = async (label: string) => {
    if (!user) return;
    setWishes((w) => w.filter((x) => x.label !== label));
    await supabase.from("user_destination_interests").delete().eq("user_id", user.id).eq("value", label);
  };

  const onSave = async () => {
    if (!user) return;
    if (!home) {
      toast({ variant: "destructive", title: "Pick the city you fly from", description: "It sharpens every gateway we show you." });
      return;
    }
    setSaving(true);

    const { error: profileErr } = await supabase.from("profiles").upsert(
      { id: user.id, home_city: home.city, home_country: home.country, home_metro_code: home.metro_code, onboarded_at: new Date().toISOString() },
      { onConflict: "id" },
    );
    if (profileErr) {
      setSaving(false);
      toast({ variant: "destructive", title: "Couldn't save your profile", description: profileErr.message });
      return;
    }

    if (home.city) {
      await supabase.from("user_preferred_origins").upsert(
        { user_id: user.id, city: home.city, country: home.country, metro_code: home.metro_code, sort_order: 0 },
        { onConflict: "user_id,city,country" },
      );
    }

    if (interests.size > 0) {
      await supabase.from("user_travel_interests").upsert(
        [...interests].map((interest) => ({ user_id: user.id, interest })),
        { onConflict: "user_id,interest", ignoreDuplicates: true },
      );
    }

    // Any unsaved wishlist entry still in the picker gets added too.
    if (wishPlace) await addWish();

    try { localStorage.removeItem(HOME_AIRPORT_KEY); } catch { /* ignore */ }

    setSaving(false);
    toast({ title: "You're all set", description: "Welcome to Treverra." });
    navigate("/account", { replace: true });
  };

  if (checking) {
    return (
      <PublicLayout>
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Loading" />
        </div>
      </PublicLayout>
    );
  }

  return (
    <PublicLayout>
      <Helmet>
        <title>Welcome to Treverra</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="mx-auto w-full max-w-xl px-5 py-10 space-y-8">
        <header className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">Let's set up your trove</h1>
          <p className="text-sm text-muted-foreground">A couple of quick things and we'll tailor the gateways and guides we show you.</p>
        </header>

        {/* Home city */}
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">Where do you usually fly from?</h2>
            <p className="text-sm text-muted-foreground">Pick your city — we'll include all of its airports.</p>
          </div>
          <PlaceAutocomplete value={home} onChange={setHome} mode="city" placeholder="Search your home city…" />
        </section>

        {/* Interests */}
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">What do you travel for?</h2>
            <p className="text-sm text-muted-foreground">We'll point you to the gateways that fit. Pick as many as you like — or skip.</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {TRAVEL_INTERESTS.map((it) => (
              <ToggleChip key={it.value} label={it.label} Icon={it.Icon} fullWidth size="sm" selected={interests.has(it.value)} onClick={() => toggleInterest(it.value)} />
            ))}
          </div>
        </section>

        {/* Wishlist — add as many as you like */}
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">Destinations on your wishlist</h2>
            <p className="text-sm text-muted-foreground">
              Add a country or city — we'll tell you when we publish a new way in. Add as many as you like.
            </p>
          </div>

          {wishes.length > 0 && (
            <ul className="space-y-2">
              {wishes.map((w) => (
                <li key={w.label} className="flex items-center justify-between gap-3 rounded-md border border-border bg-background px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{w.label}</p>
                    <p className="text-xs text-muted-foreground">{w.months.length ? w.months.map(monthShort).join(", ") : "Any month"}</p>
                  </div>
                  <Button variant="ghost" size="icon" aria-label={`Remove ${w.label}`} onClick={() => void removeWish(w.label)}><X className="h-4 w-4" /></Button>
                </li>
              ))}
            </ul>
          )}

          <div className="space-y-2 rounded-md border border-dashed border-border p-3">
            <p className="text-sm font-medium text-foreground">Add to your wishlist</p>
            <PlaceAutocomplete value={wishPlace} onChange={setWishPlace} mode="place" source="cities" placeholder="Search a country or city…" />
            {wishPlace && (
              <>
                <p className="text-sm text-muted-foreground">When would you go?</p>
                <div className="flex flex-wrap gap-2">
                  {MONTHS.map((m) => (
                    <ToggleChip key={m.value} size="sm" label={m.short} selected={wishMonths.has(m.value)} onClick={() => toggleMonth(m.value)} />
                  ))}
                </div>
                <Button className="h-10" onClick={() => void addWish()} disabled={addingWish}>
                  {addingWish ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add to wishlist"}
                </Button>
              </>
            )}
          </div>
        </section>

        <div className="flex items-center gap-3 pt-2">
          <Button className="h-11" onClick={() => void onSave()} disabled={saving}>
            {saving ? (<><Loader2 className="h-4 w-4 animate-spin" /> Saving…</>) : "Save and continue"}
          </Button>
          <span className="text-xs text-muted-foreground">You can change any of this later in your account.</span>
        </div>
      </div>
    </PublicLayout>
  );
}
