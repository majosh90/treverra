import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Helmet } from "react-helmet-async";
import { Loader2, MailCheck, Bookmark, Heart, BellRing, Plane } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { TreverraBrandmark } from "@/components/brand/TreverraBrandmark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { SITE_NAME } from "@/lib/seo/constants";

const schema = z.object({ email: z.string().email("Please enter a valid email address.") });
type FormValues = z.infer<typeof schema>;

const BENEFITS = [
  { Icon: Bookmark, title: "Save searches & routes", body: "Keep a search or a whole side-quest route and pick up right where you left off — on any device." },
  { Icon: Heart, title: "Follow the places you love", body: "We'll tell you the moment we publish a new way in to a destination on your wishlist." },
  { Icon: BellRing, title: "Price & route alerts", body: "Set a price to watch; we'll flag fare drops and new routes to where you're headed." },
  { Icon: Plane, title: "Your home airports", body: "Save up to three origins for one-tap searches from the cities you actually fly from." },
];

function GoogleMark() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden focusable="false">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.65l-3.57-2.77c-.99.66-2.26 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9l3.66-2.84Z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.05l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38Z" />
    </svg>
  );
}

export default function SignIn() {
  const { session, user, signInWithMagicLink, signInWithGoogle, signOut } = useAuth();
  const { toast } = useToast();
  const location = useLocation();
  const redirectPath = (location.state as { from?: string } | null)?.from ?? "/account";
  const redirectTo = `${window.location.origin}${redirectPath}`;

  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [googleLoading, setGoogleLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: "" } });

  const onSubmit = async ({ email }: FormValues) => {
    setStatus("sending");
    const { error } = await signInWithMagicLink(email, redirectTo);
    if (error) {
      setStatus("idle");
      toast({ variant: "destructive", title: "Couldn't send your link", description: error.message });
      return;
    }
    setSentTo(email);
    setStatus("sent");
  };

  const onGoogle = async () => {
    setGoogleLoading(true);
    const { error } = await signInWithGoogle(redirectTo);
    if (error) {
      setGoogleLoading(false);
      toast({ variant: "destructive", title: "Couldn't start Google sign-in", description: error.message });
    }
  };

  return (
    <PublicLayout>
      <Helmet>
        <title>{`Sign in — ${SITE_NAME}`}</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="mx-auto w-full max-w-5xl px-5 py-10 md:py-14">
        <div className="grid items-stretch gap-6 lg:grid-cols-[1.05fr_1fr] lg:gap-10">
          {/* Brand + benefits panel */}
          <div className="relative overflow-hidden rounded-2xl border border-border bg-[hsl(var(--primary)/0.06)] p-8 sm:p-10">
            <TreverraBrandmark
              className="pointer-events-none absolute -right-8 -top-10 h-56 w-44 opacity-[0.08]"
              aria-hidden
            />
            <div className="relative space-y-7">
              <div className="space-y-3">
                <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                  <TreverraBrandmark className="h-4 w-3.5" aria-hidden /> Your free trove
                </span>
                <h1 className="text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-4xl">
                  Keep your side quests.
                </h1>
                <p className="max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">
                  Sign in to save the gateways, routes, and destinations worth coming back to — and we'll
                  watch fares and new guides for the places you love.
                </p>
              </div>

              <ul className="space-y-5">
                {BENEFITS.map((b) => (
                  <li key={b.title} className="flex gap-3.5">
                    <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <b.Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-foreground">{b.title}</p>
                      <p className="text-sm leading-relaxed text-muted-foreground">{b.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Auth card */}
          <div className="flex flex-col justify-center rounded-2xl border border-border bg-card p-8 shadow-sm sm:p-10">
            {session ? (
              <div className="space-y-4">
                <h2 className="text-xl font-semibold tracking-tight text-foreground">You're signed in</h2>
                <p className="text-sm text-muted-foreground">
                  Signed in as <span className="font-medium text-foreground">{user?.email}</span>.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button asChild className="h-11"><Link to="/account">Go to your account</Link></Button>
                  <Button variant="outline" className="h-11" onClick={() => void signOut()}>Sign out</Button>
                </div>
              </div>
            ) : status === "sent" && sentTo ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-foreground">
                  <MailCheck className="h-5 w-5 text-primary" aria-hidden />
                  <h2 className="text-xl font-semibold tracking-tight">Check your email</h2>
                </div>
                <p className="text-sm text-muted-foreground">
                  We sent a sign-in link to <span className="font-medium text-foreground">{sentTo}</span>. It
                  expires in 1 hour and works once.
                </p>
                <Button
                  variant="ghost"
                  className="h-11 px-0 text-primary hover:bg-transparent hover:underline"
                  onClick={() => { setStatus("idle"); setSentTo(null); form.reset(); }}
                >
                  Use a different email
                </Button>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <h2 className="text-xl font-semibold tracking-tight text-foreground">Sign in or create an account</h2>
                  <p className="text-sm text-muted-foreground">No passwords — use Google or a one-time email link.</p>
                </div>

                <Button type="button" variant="outline" className="h-11 w-full gap-2" onClick={() => void onGoogle()} disabled={googleLoading}>
                  {googleLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleMark />}
                  Continue with Google
                </Button>

                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="h-px flex-1 bg-border" /> or with email <span className="h-px flex-1 bg-border" />
                </div>

                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                    <FormField
                      control={form.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Email</FormLabel>
                          <FormControl>
                            <Input type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" className="h-11" disabled={status === "sending"} {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <Button type="submit" className="h-11 w-full" disabled={status === "sending"}>
                      {status === "sending" ? (<><Loader2 className="h-4 w-4 animate-spin" /> Sending…</>) : "Email me a sign-in link"}
                    </Button>
                  </form>
                </Form>

                <p className="text-xs leading-relaxed text-muted-foreground">
                  By continuing you agree to keep finding the cheaper way in. We'll only email you about the places and prices you ask us to watch.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
