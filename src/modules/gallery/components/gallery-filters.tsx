"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

const selectClass =
  "h-9 rounded-lg border border-input bg-card px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function GalleryFilters({ weeks }: { weeks: { id: string; week_number: number; theme_title: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();

  function setParams(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  }

  const type = params.get("type");
  const hasFilters = ["week", "type", "q"].some((k) => params.get(k));

  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Media type" className="flex rounded-lg bg-muted p-1">
          {[
            { value: null, label: "All" },
            { value: "image", label: "Photos" },
            { value: "video", label: "Videos" },
          ].map((o) => (
            <button
              key={o.label}
              type="button"
              aria-pressed={type === o.value || (!type && !o.value)}
              onClick={() => setParams({ type: o.value })}
              className={cn(
                "rounded-md px-3 py-1 text-sm font-medium transition-colors",
                type === o.value || (!type && !o.value) ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
        {weeks.length > 1 && (
          <select
            aria-label="Week"
            className={selectClass}
            value={params.get("week") ?? ""}
            onChange={(e) => setParams({ week: e.target.value || null })}
          >
            <option value="">All weeks</option>
            {weeks.map((w) => (
              <option key={w.id} value={w.id}>
                Week {w.week_number}: {w.theme_title}
              </option>
            ))}
          </select>
        )}
        {pending && <Spinner />}
      </div>
      <form
        role="search"
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
          setParams({ q: q || null });
        }}
      >
        <div className="relative md:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" defaultValue={params.get("q") ?? ""} placeholder="Search names or titles" className="h-9 pl-8" aria-label="Search entries" />
        </div>
        {hasFilters && (
          <Button type="button" variant="ghost" onClick={() => start(() => router.replace(pathname, { scroll: false }))}>
            <X /> Clear
          </Button>
        )}
      </form>
    </div>
  );
}
