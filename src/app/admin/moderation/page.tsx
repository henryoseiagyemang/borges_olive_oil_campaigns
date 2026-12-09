import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { z } from "zod";
import { ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { requireStaff } from "@/lib/authz/session";
import { cn } from "@/lib/utils";
import { listFilterCampaigns } from "@/modules/participants/server/queries";
import { ModerationCard } from "@/modules/submissions/components/moderation-card";
import { getModerationQueue } from "@/modules/submissions/server/queries";

export const metadata: Metadata = { title: "Moderation" };

const STATUS_TABS = [
  { value: "pending_review", label: "To review" },
  { value: "flagged", label: "Flagged" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Changes requested" },
] as const;

const filtersSchema = z.object({
  status: z.enum(["pending_review", "flagged", "approved", "rejected"]).catch("pending_review"),
  campaign: z.uuid().optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(1000).catch(1),
});

function href(f: { status: string; campaign?: string; page?: number }) {
  const p = new URLSearchParams({ status: f.status });
  if (f.campaign) p.set("campaign", f.campaign);
  if (f.page && f.page > 1) p.set("page", String(f.page));
  return `/admin/moderation?${p}`;
}

async function Queue({ searchParams }: { searchParams: PageProps<"/admin/moderation">["searchParams"] }) {
  await requireStaff();
  const filters = filtersSchema.parse(await searchParams);
  const [{ rows, total, pageSize }, campaigns] = await Promise.all([getModerationQueue(filters), listFilterCampaigns()]);
  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Status" className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
          {STATUS_TABS.map((t) => (
            <Link
              key={t.value}
              href={href({ status: t.value, campaign: filters.campaign })}
              aria-current={filters.status === t.value ? "page" : undefined}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                filters.status === t.value ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        {campaigns.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            <Button asChild size="sm" variant={filters.campaign ? "ghost" : "secondary"}>
              <Link href={href({ status: filters.status })}>All campaigns</Link>
            </Button>
            {campaigns.map((c) => (
              <Button key={c.id} asChild size="sm" variant={filters.campaign === c.id ? "secondary" : "ghost"}>
                <Link href={href({ status: filters.status, campaign: c.id })}>{c.title}</Link>
              </Button>
            ))}
          </div>
        )}
      </div>

      {rows.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ShieldCheck />
            </EmptyMedia>
            <EmptyTitle>{filters.status === "pending_review" ? "All caught up" : "Nothing here"}</EmptyTitle>
            <EmptyDescription>
              {filters.status === "pending_review"
                ? "No entries are waiting for review. New submissions appear here, oldest first."
                : "No entries have this status."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {total} entr{total === 1 ? "y" : "ies"}
            {filters.status === "pending_review" && ", oldest first"}
          </p>
          <div className="grid gap-6 lg:grid-cols-2">
            {rows.map((row) => (
              <ModerationCard key={row.submission_id} item={row} />
            ))}
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-center gap-2 text-sm">
              {filters.page > 1 && (
                <Button asChild variant="outline" size="sm">
                  <Link href={href({ ...filters, page: filters.page - 1 })}>Previous</Link>
                </Button>
              )}
              <span className="tabular text-muted-foreground">
                Page {filters.page} of {pages}
              </span>
              {filters.page < pages && (
                <Button asChild variant="outline" size="sm">
                  <Link href={href({ ...filters, page: filters.page + 1 })}>Next</Link>
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function ModerationPage({ searchParams }: PageProps<"/admin/moderation">) {
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Manage"
        title="Moderation"
        description="Review entries before they appear in the gallery. Approved entries go live and can receive votes."
      />
      <Suspense fallback={<PageSkeleton blocks={4} grid />}>
        <Queue searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
