import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Loader2, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/button";
import { DestinationAutocomplete, type AirportSelection } from "@/components/DestinationAutocomplete";
import { ToggleChip } from "@/components/accounts/ToggleChip";
import { useToast } from "@/hooks/use-toast";
import { TRAVEL_INTERESTS, MONTHS, monthShort } from "@/lib/accounts/interests";
import { SITE_NAME } from "@/lib/seo/constants";

interface FollowRow {
  id: string;
  value: string;
  months: number[];
  label: string;
}

function SectionCard({ title, blurb }: { title: string; blurb: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">Coming soon</span>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{blurb}</p>
    </div>
  );
}

export default function Account() {
  const { user, signOut } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [homeLabel, setHomeLabel] = useState<string | null>(null);
  const [interests, setInterests] = useState<Set<string>>(new Set());
  const [follows, setFollows] = useState<FollowRow[]>([]);

  const [newPlace, setNewPlace] = useState<AirportSelection | null>(null);
  const [newMonths, setNewMonths] = useState<Set<number>>(new Set());
  const [addingFollow, setAddingFollow] = useState(false);

  const loadFollows = useCallback(async (userId: string) => {
    const { data: rows } = await supabase
      .from("user_destination_interests")
      .select("id, value, months")
      .eq("user_id", userId)
      .eq("scope", "iata");
    const list = rows ?? [];
    const codes = [...new Set(list.map((r) => r.value))];
    const labels = new Map<string, string>();
    if (codes.length > 0) {
      const { data: airports } = await supabase
        .from("airports")
        .select("iata_code, city, country")
        .in("iata_code", codes);
      for (const a of airports ?? []) labels.set(a.iata_code, `${a.city} (${a.iata_code})`);
    }
    setFollows(
      list.map((r) => ({
        id: r.id,
        value: r.value,
        months: (r.months ?? []) as number[],
        label: labels.get(r.value) ?? r.value,
      })),
    );
  }, []);

  useEffect(() => {
    if (!user) return;
    let ignore = false;
    (async () => {
      const { data: profile } = await supabase
        .from("profiles")
        .select("email, onboarded_at, home_airport_iata")
        .eq("id", user.id)
        .maybeSingle();

      if (ignore) return;
      if (!profile?.onboarded_at) {
        navigate("/onboarding", { replace: true });
        return;
      }
      setEmail(profile.email ?? user.email ?? "");

      if (profile.home_airport_iata) {
        const { data: ha } = await supabase
          .from("airports")
          .select("city, iata_code")
          .eq("iata_code", profile.home_airport_iata)
          .maybeSingle();
        setHomeLabel(ha ? `${ha.city} (${ha.iata_code})` : profile.home_airport_iata);
      }

      const { data: ti } = await supabase
        .from("user_travel_interests")
        .select("interest")
        .eq("user_id", user.id);
      setInterests(new Set((ti ?? []).map((r) => r.interest)));

      await loadFollows(user.id);
      setLoading(false);
    })();
    return () => {
      ignore = true;
    };
  }, [user, navigate, loadFollows]);

  const toggleInterest = async (value: string) => {
    if (!user) return;
    const has = interests.has(value);
    const next = new Set(interests);
    if (has) next.delete(value);
    else next.add(value);
    setInterests(next); // optimistic
    if (has) {
      await supabase.from("user_travel_interests").delete().eq("user_id", user.id).eq("interest", value);
    } else {
      await supabase
        .from("user_travel_interests")
        .upsert({ user_id: user.id, interest: value }, { onConflict: "user_id,interest", ignoreDuplicates: true });
    }
  };

  const removeFollow = async (id: string) => {
    if (!user) return;
    setFollows((f) => f.filter((row) => row.id !== id));
    await supabase.from("user_destination_interests").delete().eq("id", id);
  };

  const addFollow = async () => {
    if (!user || !newPlace) return;
    setAddingFollow(true);
    const { error } = await supabase.from("user_destination_interests").upsert(
      {
        user_id: user.id,
        scope: "iata",
        value: newPlace.iata_code,
        months: [...newMonths].sort((a, b) => a - b),
      },
      { onConflict: "user_id,scope,value" },
    );
    if (error) {
      toast({ variant: "destructive", title: "Couldn't follow that place", description: error.message });
    } else {
      setNewPlace(null);
      setNewMonths(new Set());
      await loadFollows(user.id);
    }
    setAddingFollow(false);
  };

  const toggleMonth = (val: number) =>
    setNewMonths((s) => {
      const next = new Set(s);
      if (next.has(val)) next.delete(val);
      else next.add(val);
      return next;
    });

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
            {/* Profile */}
            <div className="rounded-lg border border-border bg-card p-5">
              <h2 className="text-base font-semibold text-foreground">Profile</h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Email</dt>
                  <dd className="text-foreground">{email}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Home airport</dt>
                  <dd className="text-foreground">{homeLabel ?? "Not set yet"}</dd>
                </div>
              </dl>
            </div>

            {/* Interests */}
            <div className="rounded-lg border border-border bg-card p-5">
              <h2 className="text-base font-semibold text-foreground">What you travel for</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Tap to add or remove — we use these to surface gateways that fit.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {TRAVEL_INTERESTS.map((it) => (
                  <ToggleChip
                    key={it.value}
                    label={it.label}
                    selected={interests.has(it.value)}
                    onClick={() => void toggleInterest(it.value)}
                  />
                ))}
              </div>
            </div>

            {/* Followed places */}
            <div className="rounded-lg border border-border bg-card p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">Places you follow</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  We'll tell you when we publish a new way in to these.
                </p>
              </div>

              {follows.length > 0 ? (
                <ul className="space-y-2">
                  {follows.map((f) => (
                    <li
                      key={f.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-border bg-background px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{f.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {f.months.length ? f.months.map(monthShort).join(", ") : "Any month"}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Unfollow ${f.label}`}
                        onClick={() => void removeFollow(f.id)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">You're not following anywhere yet.</p>
              )}

              {/* Add a follow */}
              <div className="space-y-3 border-t border-border pt-4">
                <p className="text-sm font-medium text-foreground">Follow another place</p>
                <DestinationAutocomplete value={newPlace} onChange={setNewPlace} placeholder="Search a city or airport…" />
                {newPlace && (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {MONTHS.map((m) => (
                        <ToggleChip
                          key={m.value}
                          size="sm"
                          label={m.short}
                          selected={newMonths.has(m.value)}
                          onClick={() => toggleMonth(m.value)}
                        />
                      ))}
                    </div>
                    <Button className="h-10" onClick={() => void addFollow()} disabled={addingFollow}>
                      {addingFollow ? <Loader2 className="h-4 w-4 animate-spin" /> : "Follow this place"}
                    </Button>
                  </>
                )}
              </div>
            </div>

            <SectionCard
              title="Saved searches"
              blurb="Keep a search and pick up right where you left off, on any device."
            />
            <SectionCard
              title="Email preferences"
              blurb="Choose what lands in your inbox — starting with the weekly roundup of new guides."
            />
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
