import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ParticipantAvatar } from "@/modules/participants/components/participant-avatar";
import type { OverallRow, WeekRow } from "../server/queries";
import { Movement } from "./movement";

/** Small bar chart of weekly votes (or entries when totals are hidden). */
function WeeklyBars({ weekly, weeks }: { weekly: OverallRow["weekly"]; weeks: number }) {
  const byWeek = new Map(weekly.map((w) => [w.week_number, w.votes]));
  const max = Math.max(1, ...weekly.map((w) => w.votes ?? 1));
  return (
    <div className="flex h-7 items-end gap-0.5" aria-hidden>
      {Array.from({ length: weeks }, (_, i) => {
        const v = byWeek.get(i + 1);
        const entered = byWeek.has(i + 1);
        const height = !entered ? 8 : v === undefined ? 60 : Math.max(10, (v / max) * 100);
        return (
          <span
            key={i}
            title={entered ? `Week ${i + 1}${v !== undefined ? `: ${v} votes` : ""}` : `Week ${i + 1}: no entry`}
            className={cn("w-2 rounded-sm", entered ? "bg-primary/80" : "bg-muted")}
            style={{ height: `${height}%` }}
          />
        );
      })}
    </div>
  );
}

export function RankingTable({
  rows,
  mode,
  totalWeeks = 0,
  highlightNumber,
}: {
  rows: (WeekRow | OverallRow)[];
  mode: "week" | "overall";
  totalWeeks?: number;
  /** Highlights the viewer's own row (portal). */
  highlightNumber?: string;
}) {
  const showVotes = rows.some((r) => r.votes !== null);
  return (
    <Card className="overflow-hidden p-0">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-16 text-center">#</TableHead>
            <TableHead>Participant</TableHead>
            {mode === "week" && <TableHead className="hidden md:table-cell">Entry</TableHead>}
            {mode === "overall" && <TableHead className="hidden sm:table-cell">Weeks</TableHead>}
            {showVotes && <TableHead className="text-right">Votes</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.participant_number} className={cn(r.participant_number === highlightNumber && "bg-brand-yellow/15")}>
              <TableCell className="text-center">
                <div className="flex flex-col items-center leading-tight">
                  <span className="font-display text-lg font-semibold tabular">{r.rank_position}</span>
                  <Movement current={r.rank_position} previous={r.previous_rank} />
                </div>
              </TableCell>
              <TableCell>
                <Link href={`/p/${r.participant_number}`} className="flex items-center gap-3 hover:underline">
                  <ParticipantAvatar name={r.full_name} path={r.avatar_path} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{r.full_name}</span>
                    <span className="block font-mono text-xs text-muted-foreground">{r.participant_number}</span>
                  </span>
                </Link>
              </TableCell>
              {mode === "week" && "submission_id" in r && (
                <TableCell className="hidden md:table-cell">
                  <Link href={`/entries/${r.submission_id}`} className="text-sm text-muted-foreground hover:text-foreground hover:underline">
                    {r.submission_title}
                  </Link>
                </TableCell>
              )}
              {mode === "overall" && "weekly" in r && (
                <TableCell className="hidden sm:table-cell">
                  <div className="flex items-center gap-3">
                    <WeeklyBars weekly={r.weekly} weeks={totalWeeks} />
                    <span className="text-xs text-muted-foreground tabular">
                      {r.weeks_entered}/{totalWeeks}
                    </span>
                  </div>
                </TableCell>
              )}
              {showVotes && (
                <TableCell className="text-right font-semibold tabular">{r.votes === null ? "—" : formatNumber(r.votes)}</TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}
