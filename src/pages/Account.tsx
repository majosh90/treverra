import { useCallback, useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { format, parseISO } from "date-fns";
import { Loader2, X, Pencil } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { PlaceAutocomplete, type PlaceSelection } from "@/components/PlaceAutocomplete";
import { ToggleChip } from "@/components/accounts/ToggleChip";
import { useToast } from "@/hooks/use-toast";
import { TRAVEL_INTERESTS, MONTHS, monthShort } from "@/lib/accounts/interests";
import { migrateAnonSavedSearches } from "@/lib/accounts/savedSearches";
import { loadPreferredOrigins, syncPrimaryOrigin, MAX_ORIGINS, type PreferredOrigin } from "@/lib/accounts/origins";
import { SITE_NAME } from "@/lib/seo/constants";

interface WishRow { id: string; label: string; months: number[]; kind: string; }
interface SavedSearchRow {
  id: string;
  label: string | null;
  destination_iata: string | null;
  gateway_iata: string | null;
  date_start: string | null;
  date_end: string | null;
  date_mode: string | null;
  target_date: string | null;
  flex_days: number | null;
  months: number[];
  price_threshold: number | null;
  last_seen_price: number | null;
  alert_enabled: boolean;
}
interface SavedGatewayRow { id: string; label: string; alert_enabled: boolean; }

function describeWhen(r: SavedSearchRow): string {
  if (r.date_mode === "any") return "Any month";
  if (r.date_mode === "months") return r.months.length ? r.months.map(monthShort).join(", ") : "Any month";
  if (r.date_mode === "flexible" && r.target_date) {
    try { return `≈ ${format(parseISO(r.target_date), "MMM yyyy")}, ±${r.flex_days ?? 7}d`; } catch { /* */ }
  }
  if (r.date_start || r.date_end) return [r.date_start, r.date_end].filter(Boolean).join(" → ");
  return "Any dates";
}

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
  const [origins, setOrigins] = useState<PreferredOrigin[]>([]);
  const [newOrigin, setNewOrigin] = useState<PlaceSelection | null>(null);
  const [addingOrigin, setAddingOrigin] = useState(false);

  const [newPlace, setNewPlace] = useState<PlaceSelection | null>(null);
  const [newMonths, setNewMonths] = useState<Set<number>>(new Set());
  const [adding, setAdding] = useState(false);

  // editing state
  const [editWishId, setEditWishId] = useState<string | null>(null);
  const [editWishMonths, setEditWishMonths] = useState<Set<number>>(new Set());
  const [editSearchId, setEditSearchId] = useState<string | null>(null);
  const [draftMode, setDraftMode] = useState<"any" | "months" | "flexible">("any");
  const [draftMonths, setDraftMonths] = useState<Set<number>>(new Set());
  const [draftFlex, setDraftFlex] = useState(7);
  const [draftAnchor, setDraftAnchor] = useState<string | null>(null);
  const [draftThreshold, setDraftThreshold] = useState("");

  const loadWishes = useCallback(async (userId: string) => {
    const { data } = await supabase
      .from("user_destination_interests")
      .select("id, value, months, scope")
      .eq("user_id", userId).in("scope", ["country", "city"]).order("created_at", { ascending: true });
    setWishes((data ?? []).map((r) => ({ id: r.id, label: r.value, months: (r.months ?? []) as number[], kind: r.scope })));
  }, []);

  const loadSearches = useCallback(async (userId: string) => {
    const { data } = await supabase
      .from("saved_searches")
      .select("id, label, destination_iata, gateway_iata, date_start, date_end, date_mode, target_date, flex_days, months, price_threshold, last_seen_price, alert_enabled")
      .eq("user_id", userId).order("created_at", { ascending: false });
    setSearches((data ?? []) as SavedSearchRow[]);
  }, []);

  const loadGateways = useCallback(async (userId: string) => {
    const { data } = await supabase
      .from("saved_destinations").select("id, destination_iata, alert_enabled")
      .eq("user_id", userId).order("created_at", { ascending: false });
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
        .from("profiles").select("email, onboarded_at, home_city, home_country").eq("id", user.id).maybeSingle();
      if (ignore) return;
      if (!profile?.onboarded_at) { navigate("/onboarding", { replace: true }); return; }
      setEmail(profile.email ?? user.email ?? "");
      setHomeLabel(profile.home_city ? `${profile.home_city}, ${profile.home_country ?? ""}`.replace(/, $/, "") : null);
      const { data: ti } = await supabase.from("user_travel_interests").select("interest").eq("user_id", user.id);
      setInterests(new Set((ti ?? []).map((r) => r.interest)));
      await loadWishes(user.id);
      await migrateAnonSavedSearches(user.id);
      await loadSearches(user.id);
      await loadGateways(user.id);
      setOrigins(await loadPreferredOrigins(user.id));
      setLoading(false);
    })();
    return () => { ignore = true; };
  }, [user, navigate, loadWishes, loadSearches, loadGateways]);

  const toggleSet = (s: Set<number>, v: number) => {
    const next = new Set(s);
    if (next.has(v)) next.delete(v);
    else next.add(v);
    return next;
  };

  const toggleInterest = async (value: string) => {
    if (!user) return;
    const has = interests.has(value);
    const next = new Set(interests);
    if (has) next.delete(value);
    else next.add(value);
    setInterests(next);
    if (has) await supabase.from("user_travel_interests").delete().eq("user_id", user.id).eq("interest", value);
    else await supabase.from("user_travel_interests").upsert({ user_id: user.id, interest: value }, { onConflict: "user_id,interest", ignoreDuplicates: true });
  };

  // ---- wishlist ----
  const removeWish = async (id: string) => {
    if (!user) return;
    setWishes((w) => w.filter((r) => r.id !== id));
    await supabase.from("user_destination_interests").delete().eq("id", id);
  };
  const startEditWish = (w: WishRow) => { setEditWishId(w.id); setEditWishMonths(new Set(w.months)); };
  const saveWishMonths = async () => {
    if (!user || !editWishId) return;
    const months = [...editWishMonths].sort((a, b) => a - b);
    await supabase.from("user_destination_interests").update({ months }).eq("id", editWishId);
    setEditWishId(null);
    await loadWishes(user.id);
  };

  // ---- saved searches ----
  const removeSearch = async (id: string) => {
    setSearches((s) => s.filter((r) => r.id !== id));
    await supabase.from("saved_searches").delete().eq("id", id);
  };
  const toggleSearchAlert = async (id: string, enabled: boolean) => {
    setSearches((s) => s.map((r) => (r.id === id ? { ...r, alert_enabled: enabled } : r)));
    await supabase.from("saved_searches").update({ alert_enabled: enabled }).eq("id", id);
  };
  const startEditSearch = (r: SavedSearchRow) => {
    setEditSearchId(r.id);
    setDraftMode(r.date_mode === "months" ? "months" : r.date_mode === "flexible" ? "flexible" : "any");
    setDraftMonths(new Set(r.months ?? []));
    setDraftFlex(r.flex_days ?? 7);
    setDraftAnchor(r.target_date);
    setDraftThreshold(r.price_threshold != null ? String(r.price_threshold) : "");
  };
  const saveSearchEdit = async () => {
    if (!user || !editSearchId) return;
    const patch = {
      alert_enabled: true,
      date_mode: draftMode,
      months: draftMode === "months" ? [...draftMonths].sort((a, b) => a - b) : [],
      flex_days: draftMode === "flexible" ? draftFlex : null,
      price_threshold: draftThreshold.trim() ? Math.round(Number(draftThreshold)) : null,
    };
    await supabase.from("saved_searches").update(patch).eq("id", editSearchId);
    setEditSearchId(null);
    await loadSearches(user.id);
  };

  // ---- gateways ----
  const removeGateway = async (id: string) => {
    setGateways((g) => g.filter((r) => r.id !== id));
    await supabase.from("saved_destinations").delete().eq("id", id);
  };
  const toggleGatewayAlert = async (id: string, enabled: boolean) => {
    setGateways((g) => g.map((r) => (r.id === id ? { ...r, alert_enabled: enabled } : r)));
    await supabase.from("saved_destinations").update({ alert_enabled: enabled }).eq("id", id);
  };

  const refreshOrigins = async () => {
    if (!user) return;
    const fresh = await loadPreferredOrigins(user.id);
    setOrigins(fresh);
    await syncPrimaryOrigin(user.id, fresh[0] ?? null);
    setHomeLabel(fresh[0] ? `${fresh[0].city}, ${fresh[0].country}` : null);
  };
  const addOrigin = async () => {
    if (!user || !newOrigin || !newOrigin.city || origins.length >= MAX_ORIGINS) return;
    setAddingOrigin(true);
    const { error } = await supabase.from("user_preferred_origins").upsert(
      { user_id: user.id, city: newOrigin.city, country: newOrigin.country, metro_code: newOrigin.metro_code, sort_order: origins.length },
      { onConflict: "user_id,city,country" },
    );
    if (error) toast({ variant: "destructive", title: "Couldn't add origin", description: error.message });
    else { setNewOrigin(null); await refreshOrigins(); }
    setAddingOrigin(false);
  };
  const removeOrigin = async (id: string) => {
    if (!user) return;
    setOrigins((o) => o.filter((r) => r.id !== id));
    await supabase.from("user_preferred_origins").delete().eq("id", id);
    await refreshOrigins();
  };

  const addWish = async () => {
    if (!user || !newPlace) return;
    setAdding(true);
    const { error } = await supabase.from("user_destination_interests").upsert(
      { user_id: user.id, scope: newPlace.kind, value: newPlace.label, country: newPlace.country, city: newPlace.city, metro_code: newPlace.metro_code, months: [...newMonths].sort((a, b) => a - b) },
      { onConflict: "user_id,scope,value" },
    );
    if (error) toast({ variant: "destructive", title: "Couldn't add that", description: error.message });
    else { setNewPlace(null); setNewMonths(new Set()); await loadWishes(user.id); }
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
          <p className="text-sm text-muted-foreground">Signed in as <span className="font-medium text-foreground">{email || user?.email}</span>.</p>
        </header>

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading your trove…
          </div>
        ) : (
          <div className="space-y-4">
            {/* Profile */}
            <div className="rounded-lg border border-border bg-card p-5">
              <h2 className="text-base font-semibold text-foreground">Profile</h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Email</dt><dd className="text-foreground">{email}</dd></div>
              </dl>
            </div>

            {/* Flying from (up to 3 preferred origins) */}
            <div className="rounded-lg border border-border bg-card p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">Flying from</h2>
                <p className="mt-1 text-sm text-muted-foreground">Up to {MAX_ORIGINS} home cities. The first is your default origin in search.</p>
              </div>
              {origins.length > 0 ? (
                <ul className="space-y-2">
                  {origins.map((o, i) => (
                    <li key={o.id} className="flex items-center justify-between gap-3 rounded-md border border-border bg-background px-3 py-2">
                      <p className="min-w-0 truncate text-sm font-medium text-foreground">
                        {o.city}, {o.country}
                        {i === 0 && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">Primary</span>}
                      </p>
                      <Button variant="ghost" size="icon" aria-label={`Remove ${o.city}`} onClick={() => void removeOrigin(o.id)}><X className="h-4 w-4" /></Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No home city set yet.</p>
              )}
              {origins.length < MAX_ORIGINS && (
                <div className="space-y-2 border-t border-border pt-4">
                  <p className="text-sm font-medium text-foreground">Add a city</p>
                  <PlaceAutocomplete value={newOrigin} onChange={setNewOrigin} mode="city" placeholder="Search a city…" />
                  {newOrigin && (
                    <Button className="h-10" onClick={() => void addOrigin()} disabled={addingOrigin}>
                      {addingOrigin ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add city"}
                    </Button>
                  )}
                </div>
              )}
            </div>

            {/* Interests */}
            <div className="rounded-lg border border-border bg-card p-5">
              <h2 className="text-base font-semibold text-foreground">What you travel for</h2>
              <p className="mt-1 text-sm text-muted-foreground">Tap to add or remove — we use these to surface gateways that fit.</p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {TRAVEL_INTERESTS.map((it) => (
                  <ToggleChip key={it.value} label={it.label} Icon={it.Icon} fullWidth size="sm" selected={interests.has(it.value)} onClick={() => void toggleInterest(it.value)} />
                ))}
              </div>
            </div>

            {/* Wishlist */}
            <div className="rounded-lg border border-border bg-card p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">Your wishlist</h2>
                <p className="mt-1 text-sm text-muted-foreground">Countries and cities you want to go — we'll flag new guides for them.</p>
              </div>
              {wishes.length > 0 ? (
                <ul className="space-y-2">
                  {wishes.map((w) => (
                    <li key={w.id} className="rounded-md border border-border bg-background px-3 py-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">{w.label}</p>
                          <p className="text-xs text-muted-foreground">{w.months.length ? w.months.map(monthShort).join(", ") : "Any month"}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <Button variant="ghost" size="icon" aria-label={`Edit months for ${w.label}`} onClick={() => (editWishId === w.id ? setEditWishId(null) : startEditWish(w))}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" aria-label={`Remove ${w.label}`} onClick={() => void removeWish(w.id)}><X className="h-4 w-4" /></Button>
                        </div>
                      </div>
                      {editWishId === w.id && (
                        <div className="mt-3 space-y-3 border-t border-border pt-3">
                          <p className="text-xs text-muted-foreground">Which months are you thinking?</p>
                          <div className="flex flex-wrap gap-2">
                            {MONTHS.map((m) => (
                              <ToggleChip key={m.value} size="sm" label={m.short} selected={editWishMonths.has(m.value)} onClick={() => setEditWishMonths((s) => toggleSet(s, m.value))} />
                            ))}
                          </div>
                          <div className="flex gap-2">
                            <Button size="sm" onClick={() => void saveWishMonths()}>Save</Button>
                            <Button size="sm" variant="ghost" onClick={() => setEditWishId(null)}>Cancel</Button>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Your wishlist is empty.</p>
              )}
              <div className="space-y-3 border-t border-border pt-4">
                <p className="text-sm font-medium text-foreground">Add to your wishlist</p>
                <PlaceAutocomplete value={newPlace} onChange={setNewPlace} mode="place" source="cities" placeholder="Search a country or city…" />
                {newPlace && (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {MONTHS.map((m) => (<ToggleChip key={m.value} size="sm" label={m.short} selected={newMonths.has(m.value)} onClick={() => setNewMonths((s) => toggleSet(s, m.value))} />))}
                    </div>
                    <Button className="h-10" onClick={() => void addWish()} disabled={adding}>{adding ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add to wishlist"}</Button>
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
                    <li key={g.id} className="space-y-2 rounded-md border border-border bg-background px-3 py-2.5">
                      <p className="text-sm font-medium text-foreground break-words">{g.label}</p>
                      <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
                        <label className="flex items-center gap-2 text-xs text-muted-foreground"><Switch checked={g.alert_enabled} onCheckedChange={(v) => void toggleGatewayAlert(g.id, v)} aria-label="Alerts" />Alerts</label>
                        <Button variant="ghost" size="icon" aria-label={`Remove ${g.label}`} onClick={() => void removeGateway(g.id)}><X className="h-4 w-4" /></Button>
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
                <p className="mt-1 text-sm text-muted-foreground">Pick up where you left off. Edit when you'd travel and set a price to watch.</p>
              </div>
              {searches.length > 0 ? (
                <ul className="space-y-2">
                  {searches.map((s) => (
                    <li key={s.id} className="rounded-md border border-border bg-background px-3 py-2">
                      <div className="space-y-2">
                        <div>
                          <p className="text-sm font-medium text-foreground break-words">{s.label ?? s.destination_iata}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {s.gateway_iata ? "Route" : "Search"} · {describeWhen(s)}
                            {s.price_threshold != null ? ` · alert < $${s.price_threshold}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
                          <label className="flex items-center gap-2 text-xs text-muted-foreground"><Switch checked={s.alert_enabled} onCheckedChange={(v) => void toggleSearchAlert(s.id, v)} aria-label="Alerts" />Alerts</label>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon" aria-label="Edit" onClick={() => (editSearchId === s.id ? setEditSearchId(null) : startEditSearch(s))}><Pencil className="h-4 w-4" /></Button>
                            {s.destination_iata && (<Button asChild variant="ghost" size="sm"><Link to={`/?destination=${s.destination_iata}`}>Run</Link></Button>)}
                            <Button variant="ghost" size="icon" aria-label="Remove" onClick={() => void removeSearch(s.id)}><X className="h-4 w-4" /></Button>
                          </div>
                        </div>
                      </div>

                      {editSearchId === s.id && (
                        <div className="mt-3 space-y-3 border-t border-border pt-3">
                          <p className="text-xs text-muted-foreground">When would you travel?</p>
                          <div className="flex flex-wrap gap-2">
                            <ToggleChip size="sm" label="Any month" selected={draftMode === "any"} onClick={() => setDraftMode("any")} />
                            <ToggleChip size="sm" label="Specific months" selected={draftMode === "months"} onClick={() => setDraftMode("months")} />
                            {draftAnchor && <ToggleChip size="sm" label="Flexible dates" selected={draftMode === "flexible"} onClick={() => setDraftMode("flexible")} />}
                          </div>
                          {draftMode === "months" && (
                            <div className="flex flex-wrap gap-2">
                              {MONTHS.map((m) => (<ToggleChip key={m.value} size="sm" label={m.short} selected={draftMonths.has(m.value)} onClick={() => setDraftMonths((x) => toggleSet(x, m.value))} />))}
                            </div>
                          )}
                          {draftMode === "flexible" && draftAnchor && (
                            <div className="flex items-center gap-3 text-sm text-muted-foreground">
                              <span>≈ {(() => { try { return format(parseISO(draftAnchor), "MMM yyyy"); } catch { return "your dates"; } })()}</span>
                              <Button type="button" variant="outline" size="icon" className="h-8 w-8" disabled={draftFlex <= 2} onClick={() => setDraftFlex((f) => Math.max(2, f - 1))} aria-label="Less flexible">−</Button>
                              <span className="text-xs">±{draftFlex} days</span>
                              <Button type="button" variant="outline" size="icon" className="h-8 w-8" disabled={draftFlex >= 15} onClick={() => setDraftFlex((f) => Math.min(15, f + 1))} aria-label="More flexible">+</Button>
                            </div>
                          )}
                          <div className="space-y-1">
                            <label className="text-xs text-muted-foreground">Alert me when it drops below</label>
                            <div className="flex items-center gap-2">
                              <span className="text-sm text-muted-foreground">$</span>
                              <Input type="number" inputMode="numeric" className="h-9 w-28" value={draftThreshold} onChange={(e) => setDraftThreshold(e.target.value)} placeholder={s.last_seen_price != null ? String(s.last_seen_price) : "price"} />
                              {s.last_seen_price != null && <span className="text-xs text-muted-foreground">recent total ~${s.last_seen_price}</span>}
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <Button size="sm" onClick={() => void saveSearchEdit()}>Save</Button>
                            <Button size="sm" variant="ghost" onClick={() => setEditSearchId(null)}>Cancel</Button>
                          </div>
                        </div>
                      )}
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
          <Button variant="outline" className="h-11" onClick={() => void signOut()}>Sign out</Button>
        </div>
      </div>
    </PublicLayout>
  );
}
