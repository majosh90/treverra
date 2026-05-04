import { Skeleton } from "@/components/ui/skeleton";

export function PostListSkeleton() {
  const rows = Array.from({ length: 4 });
  return (
    <>
      {/* Desktop */}
      <div className="hidden sm:block rounded-md border border-border">
        <div className="divide-y divide-border">
          {rows.map((_, i) => (
            <div key={i} className="flex items-center gap-4 p-4">
              <Skeleton className="h-5 w-16" />
              <Skeleton className="h-5 flex-1" />
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-8 w-8 rounded-full" />
            </div>
          ))}
        </div>
      </div>
      {/* Mobile */}
      <div className="sm:hidden space-y-3">
        {rows.map((_, i) => (
          <div key={i} className="rounded-lg border border-border p-4 space-y-3">
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ))}
      </div>
    </>
  );
}
