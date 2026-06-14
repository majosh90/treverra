import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/button";
import { PlaceAutocomplete, type PlaceSelection } from "@/components/PlaceAutocomplete";
import { ToggleChip } from "@/components/accounts/ToggleChip";
import { useToast } from "@/hooks/use-toast";
import { TRAVEL_INTERESTS, MONTHS, HOME_AIRPORT_KEY } from "@/lib/accounts/interests";

// Migrate the anonymous home-airport (city-level) from localStorage into a PlaceSelection.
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

export default function Onboarding() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(true);
  const [saving, setSaving] = useState(false);
  const [home, setHome] = useState<PlaceSelection | null>(null);
  const [interests, setInterests] = useState<Set<string>>(new Set());
  const [wishPlace, setWishPlace] = useState<PlaceSelection | null>(null);
  const [wishMonths, setWishMonths] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!user) return;
    let ignore = false;
    supabase
      .from("profiles")
      .select("onboarded_at")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (ignore) return;
        if (data?.onboarded_at) {
          navigate("/account", { replace: true });
          return;
        }
        setHome(loadStoredHomeCity());
        setChecking(false);
      });
    return () => {
      ignore = true;
    };
  }, [user, navigate]);

  const toggleInterest = (val: string) =>
    setInterests((s) => {
      const next = new Set(s);
      if (next.has(val)) next.delete(val);
      else next.add(val);
      return next;
    });

  const toggleMonth = (val: number) =>
    setWishMonths((s) => {
      const next = new Set(s);
      if (next.has(val)) next.delete(val);
      else next.add(val);
      return next;
    });

  const onSave = async () => {
    if (!user) return;
    if (!home) {
      toast({ variant: "destructive", title: "Pick the city you fly from", description: "It sharpens every gateway we show you." });
      return;
    }
    setSaving(true);

    const { error: profileErr } = await supabase.from("profiles").upsert(
      {
        id: user.id,
        home_city: home.city,
        home_country: home.country,
        home_metro_code: home.metro_code,
        onboarded_at: new Date().toISOString(),
      },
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
      await supabase
        .from("user_travel_interests")
        .upsert([...interests].map((interest) => ({ user_id: user.id, interest })), {
          onConflict: "user_id,interest",
          ignoreDuplicates: true,
        });
    }

    if (wishPlace) {
      await supabase.from("user_destination_interests").upsert(
        {
          user_id: user.id,
          scope: wishPlace.kind,
          value: wishPlace.label,
          country: wishPlace.country,
          city: wishPlace.city,
          metro_code: wishPlace.metro_code,
          months: [...wishMonths].sort((a, b) => a - b),
        },
        { onConflict: "user_id,scope,value" },
      );
    }

    try {
      localStorage.removeItem(HOME_AIRPORT_KEY);
    } catch {
      /* ignore */
    }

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
          <p className="text-sm text-muted-foreground">
            A couple of quick things and we'll tailor the gateways and guides we show you.
          </p>
        </header>

        {/* Home city */}
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">Where do you usually fly from?</h2>
            <p className="text-sm text-muted-foreground">
              Pick your city — we'll include all of its airports.
            </p>
          </div>
          <PlaceAutocomplete value={home} onChange={setHome} mode="city" placeholder="Search your home city…" />
        </section>

        {/* Interests */}
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">What do you travel for?</h2>
            <p className="text-sm text-muted-foreground">
              We'll point you to the gateways that fit. Pick as many as you like — or skip.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {TRAVEL_INTERESTS.map((it) => (
              <ToggleChip key={it.value} label={it.label} Icon={it.Icon} selected={interests.has(it.value)} onClick={() => toggleInterest(it.value)} />
            ))}
          </div>
        </section>

        {/* Wishlist */}
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">Tell us destinations on your wishlist</h2>
            <p className="text-sm text-muted-foreground">
              A country or a city — we'll tell you when we publish a new way in, and watch the months you'd travel.
            </p>
          </div>
          <PlaceAutocomplete value={wishPlace} onChange={setWishPlace} mode="place" placeholder="Search a country or city…" />
          {wishPlace && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">When would you go?</p>
              <div className="flex flex-wrap gap-2">
                {MONTHS.map((m) => (
                  <ToggleChip key={m.value} size="sm" label={m.short} selected={wishMonths.has(m.value)} onClick={() => toggleMonth(m.value)} />
                ))}
              </div>
            </div>
          )}
        </section>

        <div className="flex items-center gap-3 pt-2">
          <Button className="h-11" onClick={() => void onSave()} disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Saving…
              </>
            ) : (
              "Save and continue"
            )}
          </Button>
          <span className="text-xs text-muted-foreground">You can change any of this later in your account.</span>
        </div>
      </div>
    </PublicLayout>
  );
}
