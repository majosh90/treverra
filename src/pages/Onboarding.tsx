import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/button";
import { DestinationAutocomplete, type AirportSelection } from "@/components/DestinationAutocomplete";
import { ToggleChip } from "@/components/accounts/ToggleChip";
import { useToast } from "@/hooks/use-toast";
import { TRAVEL_INTERESTS, MONTHS, HOME_AIRPORT_KEY } from "@/lib/accounts/interests";

function loadStoredHomeAirport(): AirportSelection | null {
  try {
    const raw = localStorage.getItem(HOME_AIRPORT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.iata_code === "string" && typeof parsed.city === "string") {
      return parsed as AirportSelection;
    }
  } catch {
    /* ignore malformed */
  }
  return null;
}

export default function Onboarding() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(true);
  const [saving, setSaving] = useState(false);
  const [homeAirport, setHomeAirport] = useState<AirportSelection | null>(null);
  const [interests, setInterests] = useState<Set<string>>(new Set());
  const [followPlace, setFollowPlace] = useState<AirportSelection | null>(null);
  const [followMonths, setFollowMonths] = useState<Set<number>>(new Set());

  // If already onboarded, skip straight to the account page. Prefill home airport from anon localStorage.
  useEffect(() => {
    if (!user) return;
    let ignore = false;
    supabase
      .from("profiles")
      .select("onboarded_at, home_airport_iata")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (ignore) return;
        if (data?.onboarded_at) {
          navigate("/account", { replace: true });
          return;
        }
        setHomeAirport(loadStoredHomeAirport());
        setChecking(false);
      });
    return () => {
      ignore = true;
    };
  }, [user, navigate]);

  const toggle = <T,>(set: Set<T>, val: T): Set<T> => {
    const next = new Set(set);
    if (next.has(val)) next.delete(val);
    else next.add(val);
    return next;
  };

  const onSave = async () => {
    if (!user) return;
    if (!homeAirport) {
      toast({ variant: "destructive", title: "Pick your home airport", description: "It sharpens every gateway we show you." });
      return;
    }
    setSaving(true);

    const { error: profileErr } = await supabase
      .from("profiles")
      .upsert(
        { id: user.id, home_airport_iata: homeAirport.iata_code, onboarded_at: new Date().toISOString() },
        { onConflict: "id" },
      );
    if (profileErr) {
      setSaving(false);
      toast({ variant: "destructive", title: "Couldn't save your profile", description: profileErr.message });
      return;
    }

    if (interests.size > 0) {
      await supabase.from("user_travel_interests").upsert(
        [...interests].map((interest) => ({ user_id: user.id, interest })),
        { onConflict: "user_id,interest", ignoreDuplicates: true },
      );
    }

    if (followPlace) {
      await supabase.from("user_destination_interests").upsert(
        {
          user_id: user.id,
          scope: "iata",
          value: followPlace.iata_code,
          months: [...followMonths].sort((a, b) => a - b),
        },
        { onConflict: "user_id,scope,value" },
      );
    }

    // Anonymous home airport has now migrated into the account.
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
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
            Let's set up your trove
          </h1>
          <p className="text-sm text-muted-foreground">
            A couple of quick things and we'll tailor the gateways and guides we show you.
          </p>
        </header>

        {/* Home airport */}
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">Where do you usually fly from?</h2>
            <p className="text-sm text-muted-foreground">It sharpens every gateway we show you.</p>
          </div>
          <DestinationAutocomplete
            value={homeAirport}
            onChange={setHomeAirport}
            placeholder="Search your home airport…"
          />
        </section>

        {/* Travel interests */}
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">What do you travel for?</h2>
            <p className="text-sm text-muted-foreground">
              We'll point you to the gateways that fit. Pick as many as you like — or skip.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {TRAVEL_INTERESTS.map((it) => (
              <ToggleChip
                key={it.value}
                label={it.label}
                selected={interests.has(it.value)}
                onClick={() => setInterests((s) => toggle(s, it.value))}
              />
            ))}
          </div>
        </section>

        {/* Follow a place */}
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">Follow a place you love</h2>
            <p className="text-sm text-muted-foreground">
              We'll tell you the moment we publish a new way in — and watch the months you'd travel.
            </p>
          </div>
          <DestinationAutocomplete
            value={followPlace}
            onChange={setFollowPlace}
            placeholder="Search a city or airport…"
          />
          {followPlace && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">When would you go?</p>
              <div className="flex flex-wrap gap-2">
                {MONTHS.map((m) => (
                  <ToggleChip
                    key={m.value}
                    size="sm"
                    label={m.short}
                    selected={followMonths.has(m.value)}
                    onClick={() => setFollowMonths((s) => toggle(s, m.value))}
                  />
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
          <span className="text-xs text-muted-foreground">
            You can change any of this later in your account.
          </span>
        </div>
      </div>
    </PublicLayout>
  );
}
