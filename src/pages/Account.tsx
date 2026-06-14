import { useCallback, useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Loader2, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { PlaceAutocomplete, type PlaceSelection } from "@/components/PlaceAutocomplete";
import { ToggleChip } from "@/components/accounts/ToggleChip";
import { useToast } from "@/hooks/use-toast";
import { TRAVEL_INTERESTS, MONTHS, monthShort } from "@/lib/accounts/interests";
import { migrateAnonSavedSearches } from "@/lib/accounts/savedSearches";
import { SITE_NAME } from "@/lib/seo/constants";

interface WishRow { id: string; label: string; months: number[]; kind: string; }
interface SavedSearchRow {
  id: string;
  label: string | null;
  destination_iata: string | null;
  gateway_iata: string | null;
  date_start: string | null;
  date_end: string | null;
  alert_enabled: boolean;
}
interface SavedGatewayRow { id: string; label: string; alert_enabled: boolean; }

export default function Account() {
  const { user, signOut } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [homeLabel, setHomeLabel] = useState<string | null>(null);
  const [interests, setInterests] = useState<Set<string>>(new Set());
  const [wishes, setWishes] = useState<WishRow[]>([]);
  const [searches, setSearches] = useState<SavedSearchRow[]>([]);
  const [gateways, setGateways] = useState<SavedGatewayRow[]>([]);

  const [newPlace, setNewPlace] = useState<PlaceSelection | null>(null);
  const [newMonths, setNewMonths] = useState<Set<number>>(new Set());
  const [adding, setAdding] = useState(false);

  const loadWishes = useCallback(async (userId: string) => {
    const { data } = await supabase
      .from("user_destination_interests")
      .select("id, value, months, scope")
      .eq("user_id", userId)
      .in("scope", ["country", "city"])
      .order("created_at", { ascending: true });
    setWishes((data ?? []).map((r) => ({ id: r.id, label: r.value, months: (r.months ?? []) as number[], kind: r.scope })));
  }, []);

  const loadSearches = useCallback(async (userId: string) => {
    const { data } = await supabase
      .from("saved_searches")
      .select("id, label, destination_iata, gateway_iata, date_start, date_end, alert_enabled")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    setSearches((data ?? []) as SavedSearchRow[]);
  }, []);

  const loadGateways = useCallback(async (userId: string) => {
    const { data } = await supabase
      .from("saved_destinations")
      .select("id, destination_iata, alert_enabled")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    const rows = data ?? [];
    const codes = [...new Set(rows.map((r) => r.destination_iata))];
    const labels = new Map<string, string>();
    if (codes.length > 0) {
      const { data: airports } = await supabase.from("airports").select("iata_code, city").in("iata_code", codes);
      for (const a of airports ?? []) labels.set(a.iata_code, `${a.city} (${a.iata_code})`);
    }
    setGateways(rows.map((r) => ({ id: r.id, label: labels.get(r.destination_iata) ?? r.destination_iata, alert_enabled: r.alert_enabled })));
  }, []);

  useEffect(() => {
    if (!user) return;
    let ignore = false;
    (async () => {
      const { data: profile } = await supabase
        .from("profiles")
        .select("email, onboarded_at, home_city, home_country")
        .eq("id", user.id)
        .maybeSingle();
      if (ignore) return;
      if (!profile?.onboarded_at) {
        navigate("/onboarding", { replace: true });
        return;
      }
      setEmail(profile.email ?? user.email ?? "");
      setHomeLabel(profile.home_city ? `${profile.home_city}, ${profile.home_country ?? ""}`.replace(/, $/, "") : null);

      const { data: ti } = await supabase.from("user_travel_interests").select("interest").eq("user_id", user.id);
      setInterests(new Set((ti ?? []).map((r) => r.interest)));

      await loadWishes(user.id);
      await migrateAnonSavedSearches(user.id);
      await loadSearches(user.id);
      await loadGateways(user.id);
      setLoading(false);
    })();
    return () => { ignore = true; };
  }, [user, navigate, loadWishes, loadSearches, loadGateways]);

  const toggleInterest = async (value: string) => {
    if (!user) return;
    const has = interests.has(value);
    const next = new Set(interests);
    if (has) next.delete(value);
    else next.add(value);
    setInterests(next);
    if (has) {
      await supabase.from("user_travel_interests").delete().eq("user_id", user.id).eq("interest", value);
    } else {
      await supabase.from("user_travel_interests").upsert({ user_id: user.id, interest: value }, { onConflict: "user_id,interest", ignoreDuplicates: true });
    }
  };

  const removeWish = async (id: string) => {
    if (!user) return;
    setWishes((w) => w.filter((row) => row.id !== id));
    await supabase.from("user_destination_interests").delete().eq("id", id);
  };

  const removeSearch = async (id: string) => {
    setSearches((s) => s.filter((row) => row.id !== id));
    await supabase.from("saved_searches").delete().eq("id", id);
  };
  const toggleSearchAlert = async (id: string, enabled: boolean) => {
    setSearches((s) => s.map((row) => (row.id === id ? { ...row, alert_enabled: enabled } : row)));
    await supabase.from("saved_searches").update({ alert_enabled: enabled }).eq("id", id);
  };

  const removeGateway = async (id: string) => {
    setGateways((g) => g.filter((row) => row.id !== id));
    await supabase.from("saved_destinations").delete().eq("id", id);
  };
  const toggleGatewayAlert = async (id: string, enabled: boolean) => {
    setGateways((g) => g.map((row) => (row.id === id ? { ...row, alert_enabled: enabled } : row)));
    await supabase.from("saved_destinations").update({ alert_enabled: enabled }).eq("id", id);
  };

  const toggleMonth = (val: number) =>
    setNewMonths((s) => {
      const next = new Set(s);
      if (next.has(val)) next.delete(val);
      else next.add(val);
      return next;
    });

  const addWish = async () => {
    if (!user || !newPlace) return;
    setAdding(true);
    const { error } = await supabase.from("user_destination_interests").upsert(
      {
        user_id: user.id,
        scope: newPlace.kind,
        value: newPlace.label,
        country: newPlace.country,
        city: newPlace.city,
        metro_code: newPlace.metro_code,
        months: [...newMonths].sort((a, b) => a - b),
      },
      { onConflict: "user_id,scope,value" },
    );
    if (error) {
      toast({ variant: "destructive", title: "Couldn't add that", description: error.message });
    } else {
      setNewPlace(null);
      setNewMonths(new Set());
      await loadWishes(user.id);
    }
    setAdding(false);
  };

  return (
    <PublicLayout>
      <Helmet>
        <title>{`Your account — ${SITE_NAME}`}</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="mx-auto w-full max-w-2xl px-5 py-10 space-y-8">
        <header className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">Your account</h1>
          <p className="text-sm text-muted-foreground">
            Signed in as <span className="font-medium text-foreground">{email || user?.email}</span>.
          </p>
        </header>

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading your trove…
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-card p-5">
              <h2 className="text-base font-semibold text-foreground">Profile</h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Email</dt>
                  <dd className="text-foreground">{email}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Flying from</dt>
                  <dd className="text-foreground">{homeLabel ?? "Not set yet"}</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-lg border border-border bg-card p-5">
              <h2 className="text-base font-semibold text-foreground">What you travel for</h2>
              <p className="mt-1 text-sm text-muted-foreground">Tap to add or remove — we use these to surface gateways that fit.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {TRAVEL_INTERESTS.map((it) => (
                  <ToggleChip key={it.value} label={it.label} Icon={it.Icon} selected={interests.has(it.value)} onClick={() => void toggleInterest(it.value)} />
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-border bg-card p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">Your wishlist</h2>
                <p className="mt-1 text-sm text-muted-foreground">Countries and cities you want to go — we'll flag new guides for them.</p>
              </div>
              {wishes.length > 0 ? (
                <ul className="space-y-2">
                  {wishes.map((w) => (
                    <li key={w.id} className="flex items-center justify-between gap-3 rounded-md border border-border bg-background px-3 py-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{w.label}</p>
                        <p className="text-xs text-muted-foreground">{w.months.length ? w.months.map(monthShort).join(", ") : "Any month"}</p>
                      </div>
                      <Button variant="ghost" size="icon" aria-label={`Remove ${w.label}`} onClick={() => void removeWish(w.id)}>
                        <X className="h-4 w-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Your wishlist is empty.</p>
              )}
              <div className="space-y-3 border-t border-border pt-4">
                <p className="text-sm font-medium text-foreground">Add to your wishlist</p>
                <PlaceAutocomplete value={newPlace} onChange={setNewPlace} mode="place" placeholder="Search a country or city…" />
                {newPlace && (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {MONTHS.map((m) => (
                        <ToggleChip key={m.value} size="sm" label={m.short} selected={newMonths.has(m.value)} onClick={() => toggleMonth(m.value)} />
                      ))}
                    </div>
                    <Button className="h-10" onClick={() => void addWish()} disabled={adding}>
                      {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add to wishlist"}
                    </Button>
                  </>
                )}
              </div>
            </div>

            {/* Saved gateways */}
            <div className="rounded-lg border border-border bg-card p-5 space-y-3">
              <div>
                <h2 className="text-base font-semibold text-foreground">Saved gateways</h2>
                <p className="mt-1 text-sm text-muted-foreground">Gateway cities you've bookmarked. Toggle alerts for lower prices or new routes.</p>
              </div>
              {gateways.length > 0 ? (
                <ul className="space-y-2">
                  {gateways.map((g) => (
                    <li key={g.id} className="flex items-center justify-between gap-3 rounded-md border border-border bg-background px-3 py-2">
                      <p className="min-w-0 truncate text-sm font-medium text-foreground">{g.label}</p>
                      <div className="flex shrink-0 items-center gap-3">
                        <label className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Switch checked={g.alert_enabled} onCheckedChange={(v) => void toggleGatewayAlert(g.id, v)} aria-label="Alerts" />
                          Alerts
                        </label>
                        <Button variant="ghost" size="icon" aria-label={`Remove ${g.label}`} onClick={() => void removeGateway(g.id)}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No saved gateways yet — bookmark one from your search results.</p>
              )}
            </div>

            {/* Saved searches & routes */}
            <div className="rounded-lg border border-border bg-card p-5 space-y-3">
              <div>
                <h2 className="text-base font-semibold text-foreground">Saved searches &amp; routes</h2>
                <p className="mt-1 text-sm text-muted-foreground">Pick up where you left off. Toggle alerts for lower prices or new routes.</p>
              </div>
              {searches.length > 0 ? (
                <ul className="space-y-2">
                  {searches.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3 rounded-md border border-border bg-background px-3 py-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{s.label ?? s.destination_iata}</p>
                        <p className="text-xs text-muted-foreground">
                          {s.gateway_iata ? "Route" : "Search"}
                          {(s.date_start || s.date_end) ? ` · ${[s.date_start, s.date_end].filter(Boolean).join(" → ")}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Switch checked={s.alert_enabled} onCheckedChange={(v) => void toggleSearchAlert(s.id, v)} aria-label="Alerts" />
                          Alerts
                        </label>
                        {s.destination_iata && (
                          <Button asChild variant="ghost" size="sm">
                            <Link to={`/?destination=${s.destination_iata}`}>Run</Link>
                          </Button>
                        )}
                        <Button variant="ghost" size="icon" aria-label="Remove" onClick={() => void removeSearch(s.id)}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No saved searches yet — save one from the search page.</p>
              )}
              <p className="text-xs text-muted-foreground">We'll start sending alerts once notifications go live.</p>
            </div>
          </div>
        )}

        <div className="pt-2">
          <Button variant="outline" className="h-11" onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      </div>
    </PublicLayout>
  );
}
