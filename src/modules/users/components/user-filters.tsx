"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { USER_ROLE_FILTERS } from "../schemas";

const selectClass =
  "h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

const KEYS = ["q", "role", "status"] as const;

/** Search + filters kept in the URL, so results are shareable and survive refresh. */
export function UserFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();

  function apply(form: FormData) {
    const next = new URLSearchParams();
    for (const key of KEYS) {
      const value = String(form.get(key) ?? "").trim();
      if (value) next.set(key, value);
    }
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`));
  }

  const hasFilters = KEYS.some((k) => params.get(k));

  return (
    <form action={apply} className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center" role="search">
      <div className="relative sm:w-72">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          name="q"
          defaultValue={params.get("q") ?? ""}
          placeholder="Name, email or BRG number"
          className="pl-8"
          aria-label="Search users"
        />
      </div>
      <select name="role" defaultValue={params.get("role") ?? ""} className={selectClass} aria-label="Role">
        <option value="">Any role</option>
        {Object.entries(USER_ROLE_FILTERS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <select name="status" defaultValue={params.get("status") ?? ""} className={selectClass} aria-label="Account status">
        <option value="">Any status</option>
        <option value="active">Active</option>
        <option value="suspended">Suspended</option>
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
