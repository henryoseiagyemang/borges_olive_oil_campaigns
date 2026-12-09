"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

const selectClass =
  "h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

export function LibraryFilters({
  campaigns,
  weeks,
  campaignId,
}: {
  campaigns: { id: string; title: string }[];
  weeks: { id: string; week_number: number; theme_title: string }[];
  campaignId: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();

  function apply(form: FormData) {
    const next = new URLSearchParams();
    for (const key of ["campaign", "week", "type", "status", "q"]) {
      const v = String(form.get(key) ?? "").trim();
      if (v) next.set(key, v);
    }
    // Changing campaign resets the week.
    if (next.get("campaign") !== campaignId) next.delete("week");
    start(() => router.replace(`${pathname}?${next}`));
  }

  return (
    <form action={apply} className="flex flex-wrap items-center gap-2" role="search">
      {campaigns.length > 1 && (
        <select name="campaign" defaultValue={campaignId} className={selectClass} aria-label="Campaign">
          {campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      )}
      {campaigns.length === 1 && <input type="hidden" name="campaign" value={campaignId} />}
      <select name="week" defaultValue={params.get("week") ?? ""} className={selectClass} aria-label="Week">
        <option value="">All weeks</option>
        {weeks.map((w) => (
          <option key={w.id} value={w.id}>
            Week {w.week_number}: {w.theme_title}
          </option>
        ))}
      </select>
      <select name="type" defaultValue={params.get("type") ?? ""} className={selectClass} aria-label="Media type">
        <option value="">Photos and videos</option>
        <option value="image">Photos</option>
        <option value="video">Videos</option>
      </select>
      <select name="status" defaultValue={params.get("status") ?? "approved"} className={selectClass} aria-label="Entry status">
        <option value="approved">Approved</option>
        <option value="pending_review">In review</option>
        <option value="flagged">Flagged</option>
        <option value="rejected">Changes requested</option>
        <option value="all">Any status</option>
      </select>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input name="q" defaultValue={params.get("q") ?? ""} placeholder="Participant or title" className="w-56 pl-8" aria-label="Search" />
      </div>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending && <Spinner />}
        Apply
      </Button>
    </form>
  );
}
