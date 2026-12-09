"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { AUDIT_CATEGORIES } from "../schemas";

const selectClass =
  "h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

/** Filters apply on change and reset paging (the cursor). A user filter set from a user's page is kept. */
export function AuditFilters({ campaigns, userName }: { campaigns: { id: string; title: string }[]; userName?: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();

  function set(key: string, value: string | null) {
    const next = new URLSearchParams(params);
    next.delete("before");
    next.delete("beforeId");
    if (value) next.set(key, value);
    else next.delete(key);
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`));
  }

  const hasFilters = ["campaign", "action", "user"].some((k) => params.get(k));

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      {campaigns.length > 1 && (
        <select
          aria-label="Campaign"
          className={selectClass}
          value={params.get("campaign") ?? ""}
          onChange={(e) => set("campaign", e.target.value || null)}
        >
          <option value="">All campaigns</option>
          {campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      )}
      <select
        aria-label="Activity type"
        className={selectClass}
        value={params.get("action") ?? ""}
        onChange={(e) => set("action", e.target.value || null)}
      >
        <option value="">All activity</option>
        {Object.entries(AUDIT_CATEGORIES).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      {params.get("user") && (
        <Button type="button" variant="secondary" size="sm" onClick={() => set("user", null)}>
          Only {userName ?? "one person"} <X />
        </Button>
      )}
      {hasFilters && (
        <Button type="button" variant="ghost" size="sm" onClick={() => start(() => router.replace(pathname))}>
          Clear filters
        </Button>
      )}
      {pending && <Spinner />}
    </div>
  );
}
