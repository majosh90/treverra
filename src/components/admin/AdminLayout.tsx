import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { TreverraLockup } from "@/components/brand/TreverraLockup";

export function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b border-border">
        <div className="mx-auto max-w-3xl px-4 py-4 flex items-center justify-between">
          <Link to="/admin" aria-label="Treverra Admin">
            <TreverraLockup height={32} />
          </Link>
          <span className="text-xs uppercase tracking-widest text-muted-foreground">
            Admin
          </span>
        </div>
      </header>
      <main className="flex-1">
        <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12">{children}</div>
      </main>
    </div>
  );
}
