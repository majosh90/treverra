import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { AdminLayout } from "@/components/admin/AdminLayout";

function CenteredSpinner() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Loading" />
    </div>
  );
}

export function AdminGate({ children }: { children: ReactNode }) {
  const { session, user, isAdmin, isLoading, signOut } = useAuth();

  if (isLoading) return <CenteredSpinner />;

  if (!session) {
    return <Navigate to="/admin/login" replace />;
  }

  if (isAdmin === null) {
    return <CenteredSpinner />;
  }

  if (isAdmin === false) {
    return (
      <AdminLayout>
        <div className="rounded-lg border border-border bg-card p-6 sm:p-8 space-y-4">
          <h1 className="text-2xl font-semibold tracking-tight">Not authorized</h1>
          <p className="text-sm text-muted-foreground">
            You are signed in as <span className="font-medium text-foreground">{user?.email}</span>,
            but this account isn't on the Treverra admin allowlist.
          </p>
          <p className="text-sm text-muted-foreground">
            If you believe this is a mistake, contact the site owner. Otherwise, sign out
            and try a different email.
          </p>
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
      </AdminLayout>
    );
  }

  return <>{children}</>;
}
