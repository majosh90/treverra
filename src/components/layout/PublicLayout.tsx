import type { ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";
import { TreverraLockup } from "@/components/brand/TreverraLockup";
import { useAuth } from "@/contexts/AuthContext";
import { isAccountsEnabled } from "@/lib/featureFlags";
import { cn } from "@/lib/utils";

export function PublicLayout({ children }: { children: ReactNode }) {
  const { session, isLoading } = useAuth();

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      "inline-flex items-center min-h-11 px-3 text-sm font-medium rounded-md transition-colors",
      isActive
        ? "text-foreground"
        : "text-muted-foreground hover:text-foreground hover:bg-accent",
    );

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b border-border">
        <div className="mx-auto max-w-6xl px-4 py-4 flex items-center justify-between gap-3">
          <Link to="/" aria-label="Treverra home" className="flex items-center">
            <TreverraLockup height={32} />
          </Link>
          <nav className="flex items-center gap-1" aria-label="Primary">
            <NavLink to="/" end className={navLinkClass}>
              Search
            </NavLink>
            <NavLink to="/blog" className={navLinkClass}>
              Blog
            </NavLink>
            {isAccountsEnabled() && !isLoading && (session ? (
              <NavLink to="/account" className={navLinkClass}>
                Account
              </NavLink>
            ) : (
              <NavLink to="/signin" className={navLinkClass}>
                Sign in
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-border mt-12">
        <div className="mx-auto max-w-6xl px-4 py-6 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} Treverra
        </div>
      </footer>
    </div>
  );
}

export default PublicLayout;
