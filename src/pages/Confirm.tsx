import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { CheckCircle2, AlertCircle } from "lucide-react";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export default function Confirm() {
  const [params] = useSearchParams();
  const status = params.get("status");
  const isSuccess = status === "success";

  return (
    <PublicLayout>
      <Helmet>
        <title>
          {isSuccess
            ? "Subscription confirmed — Treverra"
            : "Confirmation link invalid — Treverra"}
        </title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="mx-auto max-w-xl px-4 py-16">
        {isSuccess ? (
          <Alert>
            <CheckCircle2 className="h-4 w-4" />
            <AlertTitle>Subscription confirmed</AlertTitle>
            <AlertDescription className="mt-2 space-y-4">
              <p>
                Thanks for subscribing. We'll send you the occasional note about
                gateway cities, flight tactics, and travel inspiration.
              </p>
              <Button asChild variant="outline" className="min-h-11">
                <Link to="/blog">Continue browsing</Link>
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Confirmation link invalid</AlertTitle>
            <AlertDescription className="mt-2 space-y-4">
              <p>
                This link is invalid or has expired. Please try subscribing
                again from any blog post.
              </p>
              <Button asChild variant="outline" className="min-h-11">
                <Link to="/blog">Try subscribing again</Link>
              </Button>
            </AlertDescription>
          </Alert>
        )}
      </div>
    </PublicLayout>
  );
}
