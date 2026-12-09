"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

const selectClass =
  "h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

/** Search + filters kept in the URL, so results are shareable and survive refresh. */
export function ParticipantFilters({
  campaigns,
  lockedCampaignId,
}: {
  campaigns: { id: string; title: string }[];
  /** On a campaign's Participants tab the campaign filter is fixed. */
  lockedCampaignId?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();

  function apply(form: FormData) {
    const next = new URLSearchParams();
    for (const key of ["q", "campaign", "status"] as const) {
      const value = String(form.get(key) ?? "").trim();
      if (value) next.set(key, value);
    }
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`));
  }

  const hasFilters = ["q", "campaign", "status"].some((k) => params.get(k));

  return (
    <form action={apply} className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center" role="search">
      <div className="relative sm:w-72">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          name="q"
          defaultValue={params.get("q") ?? ""}
          placeholder="Name, email or BRG number"
          className="pl-8"
          aria-label="Search participants"
        />
      </div>
      {!lockedCampaignId && (
        <select name="campaign" defaultValue={params.get("campaign") ?? ""} className={selectClass} aria-label="Campaign">
          <option value="">All campaigns</option>
          {campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      )}
      <select name="status" defaultValue={params.get("status") ?? ""} className={selectClass} aria-label="Participation status">
        <option value="">Any status</option>
        <option value="active">Active</option>
        <option value="disqualified">Disqualified</option>
        <option value="withdrawn">Withdrawn</option>
      </select>
      <div className="flex gap-2">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending && <Spinner />}
          Search
        </Button>
        {hasFilters && (
          <Button type="button" variant="ghost" onClick={() => start(() => router.replace(pathname))}>
            <X /> Clear
          </Button>
        )}
      </div>
    </form>
  );
}
