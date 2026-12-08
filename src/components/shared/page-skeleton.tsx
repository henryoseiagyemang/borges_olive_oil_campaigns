import { Skeleton } from "@/components/ui/skeleton";

/** Generic loading state for a page: header + content blocks. Used by route loading.tsx files. */
export function PageSkeleton({ blocks = 2, grid = false }: { blocks?: number; grid?: boolean }) {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading">
      <div className="space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-9 w-60" />
      </div>
      <div className={grid ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3" : "space-y-4"}>
        {Array.from({ length: blocks }, (_, i) => (
          <Skeleton key={i} className={grid ? "h-40 rounded-xl" : "h-28 w-full rounded-xl"} />
        ))}
      </div>
    </div>
  );
}
