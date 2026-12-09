import Link from "next/link";
import { UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatDate } from "@/lib/format";
import { ParticipantAvatar } from "@/modules/participants/components/participant-avatar";
import { USERS_PAGE_SIZE, type UserFilters } from "../schemas";
import type { UserRow } from "../server/queries";

export function UsersTable({ rows, total, filters }: { rows: UserRow[]; total: number; filters: UserFilters }) {
  if (rows.length === 0) {
    const filtered = Boolean(filters.q || filters.role || filters.status);
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <UserRound />
          </EmptyMedia>
          <EmptyTitle>{filtered ? "No users match" : "No users yet"}</EmptyTitle>
          <EmptyDescription>
            {filtered
              ? "Try a different name, email or BRG number, or clear the filters."
              : "People appear here after they first sign in with Google."}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const pages = Math.max(1, Math.ceil(total / USERS_PAGE_SIZE));
  const pageHref = (page: number) => {
    const p = new URLSearchParams();
    if (filters.q) p.set("q", filters.q);
    if (filters.role) p.set("role", filters.role);
    if (filters.status) p.set("status", filters.status);
    if (page > 1) p.set("page", String(page));
    return `/admin/users${p.size ? `?${p}` : ""}`;
  };

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>Roles</TableHead>
              <TableHead className="hidden lg:table-cell">Joined</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.user_id} className="relative">
                <TableCell>
                  <div className="flex items-center gap-3">
                    <ParticipantAvatar name={r.full_name} path={r.avatar_path} />
                    <div className="min-w-0">
                      <Link href={`/admin/users/${r.user_id}`} className="font-medium after:absolute after:inset-0 hover:underline">
                        {r.full_name}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">{r.email}</p>
                    </div>
                    {r.account_status === "suspended" && <StatusBadge tone="danger">Suspended</StatusBadge>}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1.5">
                    {r.is_super_admin && <StatusBadge tone="brand">Super admin</StatusBadge>}
                    {r.staff_campaigns > 0 && (
                      <StatusBadge tone="info">
                        Staff · {r.staff_campaigns} campaign{r.staff_campaigns === 1 ? "" : "s"}
                      </StatusBadge>
                    )}
                    {r.participant_number && (
                      <StatusBadge tone="success">
                        <span className="font-mono">{r.participant_number}</span>
                      </StatusBadge>
                    )}
                    {!r.is_super_admin && r.staff_campaigns === 0 && !r.participant_number && (
                      <span className="text-xs text-muted-foreground">No role</span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">{formatDate(r.created_at)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>
          {total} user{total === 1 ? "" : "s"}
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
