import { useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, MailCheck } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";

const schema = z.object({
  email: z.string().email("Please enter a valid email address."),
});
type FormValues = z.infer<typeof schema>;

export default function AdminLogin() {
  const { session, user, signInWithMagicLink, signOut } = useAuth();
  const { toast } = useToast();
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [sentTo, setSentTo] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "" },
  });

  const onSubmit = async ({ email }: FormValues) => {
    setStatus("sending");
    const { error } = await signInWithMagicLink(email, `${window.location.origin}/admin`);
    if (error) {
      setStatus("idle");
      toast({
        variant: "destructive",
        title: "Couldn't send magic link",
        description: error.message,
      });
      return;
    }
    setSentTo(email);
    setStatus("sent");
  };

  return (
    <AdminLayout>
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            Sign in to Treverra Admin
          </h1>
          <p className="text-sm text-muted-foreground">
            Enter your admin email and we'll send you a one-time sign-in link.
          </p>
        </div>

        {session && (
          <div className="rounded-md border border-border bg-muted/40 p-4 text-sm space-y-3">
            <p>
              You're already signed in as{" "}
              <span className="font-medium">{user?.email}</span>.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <Button asChild className="h-11">
                <Link to="/admin">Continue to Admin</Link>
              </Button>
              <Button
                variant="outline"
                className="h-11"
                onClick={() => {
                  void signOut();
                }}
              >
                Sign out
              </Button>
            </div>
          </div>
        )}

        {status === "sent" && sentTo ? (
          <div className="rounded-lg border border-border bg-card p-6 space-y-3">
            <div className="flex items-center gap-2 text-foreground">
              <MailCheck className="h-5 w-5" aria-hidden />
              <h2 className="text-lg font-semibold">Check your email</h2>
            </div>
            <p className="text-sm text-muted-foreground">
              We sent a sign-in link to{" "}
              <span className="font-medium text-foreground">{sentTo}</span>. The
              link expires in 1 hour and can only be used once.
            </p>
            <Button
              variant="ghost"
              className="h-11 px-0 text-primary hover:bg-transparent hover:underline"
              onClick={() => {
                setStatus("idle");
                setSentTo(null);
                form.reset();
              }}
            >
              Send another link
            </Button>
          </div>
        ) : (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        autoComplete="email"
                        inputMode="email"
                        placeholder="you@example.com"
                        className="h-11"
                        disabled={status === "sending"}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button
                type="submit"
                className="h-11 w-full"
                disabled={status === "sending"}
              >
                {status === "sending" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Sending…
                  </>
                ) : (
                  "Send magic link"
                )}
              </Button>
            </form>
          </Form>
        )}
      </div>
    </AdminLayout>
  );
}
