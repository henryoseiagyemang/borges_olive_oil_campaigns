"use client";

import Link from "next/link";
import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { NumberRoll } from "@/components/motion/number-roll";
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

type Row = WeekRow | OverallRow;

/**
 * Remembers the previous standings across live refreshes (router.refresh()
 * re-renders this with new rows). Returns the participants whose votes or
 * position changed since the last render; nothing on first render.
 */
function useChanged(rows: Row[]) {
  const [prev, setPrev] = useState(rows);
  const [changed, setChanged] = useState<Set<string>>(new Set());
  if (prev !== rows) {
    const before = new Map(prev.map((r) => [r.participant_number, r]));
    const next = new Set<string>();
    for (const r of rows) {
      const b = before.get(r.participant_number);
      if (b && (b.votes !== r.votes || b.rank_position !== r.rank_position)) next.add(r.participant_number);
    }
    setPrev(rows);
    setChanged(next);
  }
  return changed;
}

export function RankingTable({
  rows,
  mode,
  totalWeeks = 0,
  highlightNumber,
}: {
  rows: Row[];
  mode: "week" | "overall";
  totalWeeks?: number;
  /** Highlights the viewer's own row (portal). */
  highlightNumber?: string;
}) {
  const reduce = useReducedMotion();
  const changed = useChanged(rows);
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
          {rows.map((r) => {
            const isChanged = changed.has(r.participant_number);
            return (
              <motion.tr
                key={r.participant_number}
                layout={reduce ? false : "position"}
                transition={{ duration: 0.38, ease: [0.77, 0, 0.175, 1] }}
                data-slot="table-row"
                className={cn(
                  "border-b transition-colors hover:bg-muted/50",
                  r.participant_number === highlightNumber && "bg-brand-yellow/15",
                  isChanged && "animate-row-flash",
                )}
              >
                <TableCell className="text-center">
                  <div className="flex flex-col items-center leading-tight">
                    <span className="font-display text-lg font-semibold tabular">{r.rank_position}</span>
                    <Movement current={r.rank_position} previous={r.previous_rank} />
                  </div>
                </TableCell>
                <TableCell>
                  <Link href={`/p/${r.participant_number}`} className="group flex items-center gap-3">
                    <ParticipantAvatar name={r.full_name} path={r.avatar_path} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium group-hover:underline">{r.full_name}</span>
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
                  <TableCell className="text-right font-semibold">
                    {r.votes === null ? "—" : <NumberRoll value={r.votes} format={formatNumber} animate={isChanged} />}
                  </TableCell>
                )}
              </motion.tr>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}
