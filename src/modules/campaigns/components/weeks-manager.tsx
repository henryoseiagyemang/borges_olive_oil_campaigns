"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { formatDateTimeInZone, formatRangeInZone } from "@/lib/datetime";
import type { Tables } from "@/types/database";
import { addWeek, deleteWeek, reorderWeeks, setWeekStatus } from "../actions";
import { WEEK_ACTION_LABEL, WEEK_STATUS, weekActions, type CampaignStatus, type WeekAction } from "../lib";
import { WeekStatusBadge } from "./badges";
import { WeekEditor } from "./week-editor";

type Week = Tables<"campaign_weeks">;

export function WeeksManager({
  campaignId,
  campaignStatus,
  timezone,
  weeks,
  nowIso,
  canEdit,
}: {
  campaignId: string;
  campaignStatus: CampaignStatus;
  timezone: string;
  weeks: Week[];
  /** Server time when the page rendered: keeps "has started" consistent between server and client. */
  nowIso: string;
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState<Week | null>(null);
  const [pending, start] = useTransition();
  const now = new Date(nowIso).getTime();
  const started = (w: Week) => new Date(w.submission_opens_at).getTime() <= now;
  const movable = weeks.filter((w) => (w.status === "draft" || w.status === "scheduled") && !started(w));
  const finished = ["completed", "archived", "cancelled"].includes(campaignStatus);

  function act(label: string, fn: () => Promise<{ ok: boolean; error?: { message: string } }>) {
    start(async () => {
      const result = await fn();
      if (!result.ok) toast.error(result.error?.message ?? "Something went wrong.");
      else toast.success(label);
    });
  }

  function move(week: Week, direction: -1 | 1) {
    const ids = movable.map((w) => w.id);
    const i = ids.indexOf(week.id);
    const j = i + direction;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    act("Themes reordered", () => reorderWeeks(campaignId, ids));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Times shown in <span className="font-medium text-foreground">{timezone.replaceAll("_", " ")}</span>. Statuses
          follow the dates automatically (checked every 5 minutes).
        </p>
        {canEdit && !finished && (
          <Button variant="outline" disabled={pending} onClick={() => act("Week added", () => addWeek(campaignId))}>
            <Plus /> Add week
          </Button>
        )}
      </div>

      {weeks.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>No weeks yet</EmptyTitle>
            <EmptyDescription>Add the first week to start planning themes.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ol className="divide-y overflow-hidden rounded-xl border bg-card">
          {weeks.map((week) => {
            const actions = canEdit ? weekActions(week.status, campaignStatus, started(week)) : [];
            const movableIndex = movable.findIndex((m) => m.id === week.id);
            return (
              <li key={week.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="flex items-start gap-4 sm:flex-1">
                  <span className="font-display flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-lg font-semibold text-secondary-foreground tabular">
                    {week.week_number}
                  </span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{week.theme_title}</p>
                      <WeekStatusBadge status={week.status} />
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {formatRangeInZone(week.week_start, week.week_end, timezone)} · Submit until{" "}
                      {formatDateTimeInZone(week.submission_deadline, timezone)} · Vote until{" "}
                      {formatDateTimeInZone(week.voting_closes_at, timezone)}
                    </p>
                  </div>
                </div>

                {canEdit && (
                  <div className="flex items-center gap-1 self-end sm:self-auto">
                    {movableIndex >= 0 && movable.length > 1 && (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Move week ${week.week_number} theme earlier`}
                          disabled={pending || movableIndex === 0}
                          onClick={() => move(week, -1)}
                        >
                          <ArrowUp />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Move week ${week.week_number} theme later`}
                          disabled={pending || movableIndex === movable.length - 1}
                          onClick={() => move(week, 1)}
                        >
                          <ArrowDown />
                        </Button>
                      </>
                    )}
                    <Button variant="outline" size="sm" onClick={() => setEditing(week)} disabled={finished}>
                      <Pencil /> Edit
                    </Button>
                    {(actions.length > 0 || movableIndex >= 0) && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" aria-label={`More actions for week ${week.week_number}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {actions.map((a: WeekAction) => (
                            <DropdownMenuItem
                              key={a}
                              disabled={pending}
                              onSelect={() =>
                                act(WEEK_ACTION_LABEL[a], async () => {
                                  const r = await setWeekStatus(campaignId, week.id, a);
                                  if (r.ok) toast.message(`Week ${week.week_number}: ${WEEK_STATUS[r.data as Week["status"]]?.label ?? r.data}`);
                                  return r;
                                })
                              }
                            >
                              {WEEK_ACTION_LABEL[a]}
                            </DropdownMenuItem>
                          ))}
                          {movableIndex >= 0 && weeks.length > 1 && (
                            <>
                              {actions.length > 0 && <DropdownMenuSeparator />}
                              <DropdownMenuItem
                                variant="destructive"
                                disabled={pending}
                                onSelect={() => act(`Week ${week.week_number} removed`, () => deleteWeek(campaignId, week.id))}
                              >
                                <Trash2 /> Remove week
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      <Sheet open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {editing && (
            <>
              <SheetHeader>
                <SheetTitle>
                  Week {editing.week_number}: {editing.theme_title}
                </SheetTitle>
                <SheetDescription>
                  Changes apply only to this week.
                  {editing.status === "closed" && " This week has closed, so its dates are locked."}
                </SheetDescription>
              </SheetHeader>
              <div className="px-4 pb-8">
                <WeekEditor week={editing} locked={editing.status === "closed"} onSaved={() => setEditing(null)} />
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
