import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

const schema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email is required")
    .email("Please enter a valid email address")
    .max(254, "Email is too long"),
  company: z.string().max(0).optional().or(z.literal("")),
});

type FormValues = z.infer<typeof schema>;

interface EmailCaptureFormProps {
  sourcePostSlug?: string | null;
}

export function EmailCaptureForm({ sourcePostSlug }: EmailCaptureFormProps) {
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", company: "" },
  });

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      const { data, error } = await supabase.functions.invoke(
        "subscribe-newsletter",
        {
          body: {
            email: values.email,
            company: values.company ?? "",
            source_post_slug: sourcePostSlug ?? null,
          },
        },
      );
      if (error) {
        const msg =
          (data as { error?: string } | null)?.error ??
          "Something went wrong. Please try again.";
        setServerError(msg);
        return;
      }
      setSubmitted(true);
    } catch {
      setServerError("Network error. Please try again.");
    }
  };

  if (submitted) {
    return (
      <Alert>
        <CheckCircle2 className="h-4 w-4" />
        <AlertDescription>
          Thanks! Check your inbox for a confirmation link to finish subscribing.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="newsletter-email" className="text-base font-medium">
          Get occasional travel notes from Treverra
        </Label>
        <p className="text-sm text-muted-foreground">
          Gateway cities, flight tactics, and inspiration. No spam.
        </p>
      </div>

      {/* Honeypot — hidden from real users */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          left: "-10000px",
          top: "auto",
          width: "1px",
          height: "1px",
          overflow: "hidden",
        }}
      >
        <label htmlFor="newsletter-company">Company</label>
        <input
          id="newsletter-company"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          {...register("company")}
        />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="newsletter-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          aria-invalid={errors.email ? "true" : "false"}
          aria-describedby={errors.email ? "newsletter-email-error" : undefined}
          className="min-h-11 sm:flex-1"
          {...register("email")}
        />
        <Button
          type="submit"
          disabled={isSubmitting}
          className="min-h-11 sm:w-auto"
        >
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
          Subscribe
        </Button>
      </div>

      {errors.email && (
        <p
          id="newsletter-email-error"
          className="text-sm text-destructive"
          role="alert"
        >
          {errors.email.message}
        </p>
      )}

      {serverError && (
        <Alert variant="destructive">
          <AlertDescription>{serverError}</AlertDescription>
        </Alert>
      )}
    </form>
  );
}

export default EmailCaptureForm;
