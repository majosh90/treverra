import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/button";
import { SITE_NAME } from "@/lib/seo/constants";

interface ProfileRow {
  email: string | null;
  display_name: string | null;
  home_airport_iata: string | null;
}

function SectionCard({ title, blurb }: { title: string; blurb: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
          Coming soon
        </span>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{blurb}</p>
    </div>
  );
}

export default function Account() {
  const { user, signOut } = useAuth();
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let ignore = false;
    supabase
      .from("profiles")
      .select("email, display_name, home_airport_iata")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (ignore) return;
        setProfile(data ?? null);
        setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [user]);

  const email = profile?.email ?? user?.email ?? "";
  const greetingName = profile?.display_name || email.split("@")[0] || "traveler";

  return (
    <PublicLayout>
      <Helmet>
        <title>{`Your account — ${SITE_NAME}`}</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="mx-auto w-full max-w-2xl px-5 py-10 space-y-8">
        <header className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
            Welcome back, {greetingName}.
          </h1>
          <p className="text-sm text-muted-foreground">
            Signed in as <span className="font-medium text-foreground">{email}</span>.
          </p>
        </header>

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading your account…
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
                  <dt className="text-muted-foreground">Home airport</dt>
                  <dd className="text-foreground">
                    {profile?.home_airport_iata ?? "Not set yet"}
                  </dd>
                </div>
              </dl>
            </div>

            <SectionCard
              title="What you travel for"
              blurb="Tell us your interests and we'll point you to the gateways that fit. Arriving in the next update."
            />
            <SectionCard
              title="Places you follow"
              blurb="Follow a destination and we'll tell you the moment we publish a new way in — plus watch the months you'd travel."
            />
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
