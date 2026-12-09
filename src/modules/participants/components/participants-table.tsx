import Link from "next/link";
import { Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge, type Tone } from "@/components/shared/status-badge";
import { formatDate } from "@/lib/format";
import { PARTICIPANTS_PAGE_SIZE, type ParticipantFilters } from "../schemas";
import { ParticipantAvatar } from "./participant-avatar";

type Row = {
  participant_id: string;
  participant_number: string;
  full_name: string;
  email: string;
  avatar_path: string | null;
  account_status: "active" | "suspended";
  registered_at: string;
  campaigns: unknown;
};
type Participation = { campaign_participant_id: string; title: string; status: "active" | "disqualified" | "withdrawn" };

export const PARTICIPATION_TONE: Record<Participation["status"], Tone> = {
  active: "success",
  disqualified: "danger",
  withdrawn: "neutral",
};
export const PARTICIPATION_LABEL: Record<Participation["status"], string> = {
  active: "Active",
  disqualified: "Disqualified",
  withdrawn: "Withdrawn",
};

export function ParticipantsTable({
  rows,
  total,
  filters,
  basePath,
}: {
  rows: Row[];
  total: number;
  filters: ParticipantFilters;
  basePath: string;
}) {
  if (rows.length === 0) {
    const filtered = Boolean(filters.q || filters.status || filters.campaign);
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Users />
          </EmptyMedia>
          <EmptyTitle>{filtered ? "No participants match" : "No participants yet"}</EmptyTitle>
          <EmptyDescription>
            {filtered
              ? "Try a different name, email or BRG number, or clear the filters."
              : "Participants appear here once they join a campaign you manage."}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const pages = Math.max(1, Math.ceil(total / PARTICIPANTS_PAGE_SIZE));
  const pageHref = (page: number) => {
    const p = new URLSearchParams();
    if (filters.q) p.set("q", filters.q);
    if (filters.campaign) p.set("campaign", filters.campaign);
    if (filters.status) p.set("status", filters.status);
    if (page > 1) p.set("page", String(page));
    return `${basePath}${p.size ? `?${p}` : ""}`;
  };

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Participant</TableHead>
              <TableHead className="hidden md:table-cell">Number</TableHead>
              <TableHead>Campaigns</TableHead>
              <TableHead className="hidden lg:table-cell">Registered</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => {
              const participations = (r.campaigns as Participation[]) ?? [];
              return (
                <TableRow key={r.participant_id} className="relative">
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <ParticipantAvatar name={r.full_name} path={r.avatar_path} />
                      <div className="min-w-0">
                        <Link
                          href={`/admin/participants/${r.participant_id}`}
                          className="font-medium after:absolute after:inset-0 hover:underline"
                        >
                          {r.full_name}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">{r.email}</p>
                      </div>
                      {r.account_status === "suspended" && <StatusBadge tone="danger">Suspended</StatusBadge>}
                    </div>
                  </TableCell>
                  <TableCell className="hidden font-mono text-sm md:table-cell">{r.participant_number}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1.5">
                      {participations.slice(0, 3).map((p) => (
                        <StatusBadge key={p.campaign_participant_id} tone={PARTICIPATION_TONE[p.status]}>
                          {p.title}
                          {p.status !== "active" && ` · ${PARTICIPATION_LABEL[p.status]}`}
                        </StatusBadge>
                      ))}
                      {participations.length > 3 && (
                        <span className="text-xs text-muted-foreground">+{participations.length - 3} more</span>
                      )}
                      {participations.length === 0 && <span className="text-xs text-muted-foreground">Not in a campaign</span>}
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                    {formatDate(r.registered_at)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>
          {total} participant{total === 1 ? "" : "s"}
        </span>
        {pages > 1 && (
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm" aria-disabled={filters.page <= 1} className={filters.page <= 1 ? "pointer-events-none opacity-50" : ""}>
              <Link href={pageHref(filters.page - 1)}>Previous</Link>
            </Button>
            <span className="tabular">
              Page {filters.page} of {pages}
            </span>
            <Button asChild variant="outline" size="sm" aria-disabled={filters.page >= pages} className={filters.page >= pages ? "pointer-events-none opacity-50" : ""}>
              <Link href={pageHref(filters.page + 1)}>Next</Link>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
