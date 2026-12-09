import Link from "next/link";
import { ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { formatDateTime } from "@/lib/format";
import { describeAudit } from "../audit";
import type { AuditRow } from "../server/queries";

/**
 * Newest-first activity list. Paging is keyset-based: "Older" carries the last
 * row's timestamp and id, so new entries never shift the pages.
 */
export function AuditList({
  rows,
  hasMore,
  basePath,
  params,
  showCampaign = true,
  emptyHint = "Actions like publishing, moderation decisions, staff changes and exports appear here.",
}: {
  rows: AuditRow[];
  hasMore: boolean;
  basePath: string;
  /** Current filters (without the cursor), kept when paging. */
  params: Record<string, string | undefined>;
  showCampaign?: boolean;
  emptyHint?: string;
}) {
  const query = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
    return `${basePath}${p.size ? `?${p}` : ""}`;
  };
  const paged = Boolean(params.before);

  if (rows.length === 0) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ScrollText />
          </EmptyMedia>
          <EmptyTitle>{paged ? "No older activity" : "No activity yet"}</EmptyTitle>
          <EmptyDescription>{emptyHint}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const last = rows[rows.length - 1];
  const filtersOnly = Object.fromEntries(Object.entries(params).filter(([k]) => k !== "before" && k !== "beforeId"));

  return (
    <div className="space-y-4">
      <Card className="p-0">
        <ol className="divide-y">
          {rows.map((row) => {
            const { text, detail } = describeAudit(row);
            return (
              <li key={row.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-medium">{text}</p>
                  {detail && <p className="text-sm break-words text-muted-foreground">{detail}</p>}
                  <p className="text-xs text-muted-foreground">
                    {row.actor_name ? (
                      <>
                        by {row.actor_name}
                        {row.actor_email && <span className="hidden md:inline"> ({row.actor_email})</span>}
                      </>
                    ) : (
                      "by the system"
                    )}
                    {showCampaign && row.campaign_title && <> · {row.campaign_title}</>}
                  </p>
                </div>
                <time dateTime={row.created_at} className="shrink-0 text-xs text-muted-foreground tabular">
                  {formatDateTime(row.created_at)}
                </time>
              </li>
            );
          })}
        </ol>
      </Card>
      {(hasMore || paged) && (
        <div className="flex items-center justify-end gap-2">
          {paged && (
            <Button asChild variant="outline" size="sm">
              <Link href={query(filtersOnly)}>Newest</Link>
            </Button>
          )}
          {hasMore && (
            <Button asChild variant="outline" size="sm">
              <Link href={query({ ...filtersOnly, before: last.created_at, beforeId: last.id })}>Older</Link>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
