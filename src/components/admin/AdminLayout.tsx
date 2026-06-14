import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LogOut, User } from "lucide-react";
import { TreverraLockup } from "@/components/brand/TreverraLockup";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/contexts/AuthContext";

export function AdminLayout({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const email = user?.email ?? "";

  const handleSignOut = async () => {
    await signOut();
    navigate("/admin/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b border-border">
        <div className="mx-auto max-w-6xl px-4 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 sm:gap-6 min-w-0">
            <Link to="/admin" aria-label="Treverra Admin" className="flex items-center">
              <TreverraLockup height={32} />
            </Link>
            <nav className="flex items-center gap-1">
              <AdminNavLink to="/admin/posts" label="Posts" />
              <AdminNavLink to="/admin/calendar" label="Calendar" />
              <AdminNavLink to="/admin/demand" label="Demand" />
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs uppercase tracking-widest text-muted-foreground">
              Admin
            </span>
            {user && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    className="min-h-11 min-w-11 px-2 sm:px-3 gap-2"
                    aria-label="Account menu"
                  >
                    <User className="h-4 w-4" />
                    <span className="hidden sm:inline max-w-[180px] truncate text-sm">
                      {email}
                    </span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  <DropdownMenuLabel className="font-normal">
                    <div className="text-xs text-muted-foreground">Signed in as</div>
                    <div className="truncate text-sm font-medium">{email}</div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={(e) => {
                      e.preventDefault();
                      void handleSignOut();
                    }}
                    className="min-h-11 cursor-pointer"
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>
      </header>
      <main className="flex-1">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:py-12">{children}</div>
      </main>
    </div>
  );
}

function AdminNavLink({ to, label }: { to: string; label: string }) {
  const { pathname } = useLocation();
  const active =
    pathname === to || (to === "/admin/posts" && pathname.startsWith("/admin/posts"));
  return (
    <Link
      to={to}
      className={cn(
        "rounded-md px-2.5 sm:px-3 py-2 text-sm font-medium transition-colors",
        active ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
    </Link>
  );
}
