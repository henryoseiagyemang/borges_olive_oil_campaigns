"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Ban, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ReasonDialog } from "@/components/shared/reason-dialog";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatDateTime } from "@/lib/format";
import { invalidateVotes, restoreVote } from "../actions";
import type { VoteRow } from "../server/queries";

const FLAG_LABEL: Record<string, string> = {
  ip_burst: "IP burst",
  many_devices_one_network: "Many devices, one network",
  participant_burst: "Sudden surge",
  repeat_fingerprint: "Repeated fingerprint",
};

export function VotesTable({ rows, canManage }: { rows: VoteRow[]; canManage: boolean }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const selectable = rows.filter((r) => r.status === "valid");
  const allSelected = selectable.length > 0 && selectable.every((r) => selected.has(r.id));

  const toggle = (id: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <div className="space-y-3">
      {canManage && (
        <div className="flex min-h-9 flex-wrap items-center gap-3">
          <span className="text-sm text-muted-foreground">{selected.size > 0 ? `${selected.size} selected` : "Select votes to invalidate them together"}</span>
          {selected.size > 0 && (
            <ReasonDialog
              trigger={
                <Button variant="destructive" size="sm">
                  <Ban /> Invalidate {selected.size}
                </Button>
              }
              title={`Invalidate ${selected.size} vote${selected.size === 1 ? "" : "s"}?`}
              description="They stop counting immediately on every total and leaderboard. This is recorded in the audit log and can be undone per vote."
              confirmLabel="Invalidate"
              successMessage="Votes invalidated"
              onConfirm={async (reason) => {
                const result = await invalidateVotes({ voteIds: [...selected], reason });
                if (result.ok) setSelected(new Set());
                return result.ok ? { ok: true, data: undefined } : result;
              }}
            />
          )}
        </div>
      )}
      <Card className="overflow-hidden p-0">
        <Table>
          <TableHeader>
            <TableRow>
              {canManage && (
                <TableHead className="w-10">
                  <Checkbox
                    aria-label="Select all valid votes on this page"
                    checked={allSelected}
                    onCheckedChange={(v) => setSelected(v ? new Set(selectable.map((r) => r.id)) : new Set())}
                  />
                </TableHead>
              )}
              <TableHead>When</TableHead>
              <TableHead>For</TableHead>
              <TableHead className="hidden md:table-cell">Voter</TableHead>
              <TableHead>Signals</TableHead>
              <TableHead className="w-28 text-right">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} data-state={selected.has(r.id) ? "selected" : undefined}>
                {canManage && (
                  <TableCell>
                    {r.status === "valid" && (
                      <Checkbox aria-label="Select vote" checked={selected.has(r.id)} onCheckedChange={(v) => toggle(r.id, v === true)} />
                    )}
                  </TableCell>
                )}
                <TableCell className="text-sm whitespace-nowrap text-muted-foreground">{formatDateTime(r.createdAt)}</TableCell>
                <TableCell>
                  <p className="text-sm font-medium">
                    {r.participantId ? (
                      <Link href={`/admin/participants/${r.participantId}`} className="hover:underline">
                        {r.participantName}
                      </Link>
                    ) : (
                      r.participantName
                    )}{" "}
                    <span className="font-mono text-xs text-muted-foreground">{r.participantNumber}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Week {r.weekNumber} · {r.entryTitle}
                  </p>
                </TableCell>
                <TableCell className="hidden font-mono text-xs text-muted-foreground md:table-cell">
                  {r.voter === "account" ? "account" : "device"} {r.voterShort}
                  <br />
                  ip {r.ipShort ?? "—"} · net {r.netShort ?? "—"}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {r.flags.map((f) => (
                      <StatusBadge key={f} tone="warning">
                        {FLAG_LABEL[f] ?? f}
                      </StatusBadge>
                    ))}
                    {r.flags.length === 0 && <span className="text-xs text-muted-foreground">—</span>}
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  {r.status === "valid" ? (
                    <StatusBadge tone="success">Valid</StatusBadge>
                  ) : (
                    <div className="flex flex-col items-end gap-1">
                      <StatusBadge tone="danger">Invalidated</StatusBadge>
                      {r.invalidatedReason && <span className="max-w-48 truncate text-xs text-muted-foreground">{r.invalidatedReason}</span>}
                      {canManage && (
                        <Button
                          variant="ghost"
                          size="xs"
                          disabled={pending}
                          onClick={() =>
                            start(async () => {
                              const result = await restoreVote(r.id);
                              if (!result.ok) toast.error(result.error.message);
                              else toast.success("Vote restored");
                            })
                          }
                        >
                          {pending ? <Spinner /> : <RotateCcw />} Restore
                        </Button>
                      )}
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
