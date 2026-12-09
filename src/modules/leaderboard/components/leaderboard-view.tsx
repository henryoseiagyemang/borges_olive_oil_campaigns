import Link from "next/link";
import { Trophy } from "lucide-react";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { cn } from "@/lib/utils";
import { WEEK_STATUS, type WeekStatus } from "@/modules/campaigns/lib";
import { getOverallLeaderboard, getWeekLeaderboard } from "../server/queries";
import { LiveRefresh } from "./live-refresh";
import { Podium } from "./podium";
import { RankingTable } from "./ranking-table";

type Week = { id: string; week_number: number; theme_title: string; status: WeekStatus };

/**
 * Weekly / overall leaderboard with week switcher, podium and full ranking.
 * `view` is "overall" or a week id. Used by the public page and the admin tab.
 */
export async function LeaderboardView({
  campaignId,
  weeks,
  view,
  basePath,
  highlightNumber,
}: {
  campaignId: string;
  weeks: Week[];
  view: string | undefined;
  basePath: string;
  highlightNumber?: string;
}) {
  const ranked = weeks.filter((w) => w.status === "voting" || w.status === "closed");
  const defaultWeek = ranked.find((w) => w.status === "voting") ?? ranked.at(-1);
  const selectedWeek = view && view !== "overall" ? ranked.find((w) => w.id === view) : undefined;
  const mode: "week" | "overall" = view === "overall" || (!selectedWeek && !defaultWeek) ? "overall" : "week";
  const week = selectedWeek ?? defaultWeek;

  const rows = mode === "overall" ? await getOverallLeaderboard(campaignId) : week ? await getWeekLeaderboard(week.id) : [];
  const tab = (active: boolean) =>
    cn(
      "rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
      active ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
    );

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <nav aria-label="Leaderboard" className="flex max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1">
          <Link href={`${basePath}?view=overall`} className={tab(mode === "overall")} aria-current={mode === "overall" ? "page" : undefined}>
            Overall
          </Link>
          {ranked.map((w) => (
            <Link
              key={w.id}
              href={`${basePath}?view=${w.id}`}
              className={tab(mode === "week" && week?.id === w.id)}
              aria-current={mode === "week" && week?.id === w.id ? "page" : undefined}
            >
              Week {w.week_number}
              {w.status === "voting" && <span className="ml-1.5 inline-block size-1.5 rounded-full bg-primary align-middle" aria-label="voting open" />}
            </Link>
          ))}
        </nav>
        <LiveRefresh campaignId={campaignId} />
      </div>

      {mode === "week" && week && (
        <p className="text-sm text-muted-foreground">
          Week {week.week_number}: <span className="font-medium text-foreground">{week.theme_title}</span> ·{" "}
          {WEEK_STATUS[week.status].label}
        </p>
      )}

      {rows.length === 0 ? (
        <Empty className="border border-dashed bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Trophy />
            </EmptyMedia>
            <EmptyTitle>No rankings yet</EmptyTitle>
            <EmptyDescription>
              {ranked.length === 0
                ? "Rankings appear once voting opens for the first week."
                : "Rankings appear as soon as approved entries receive votes."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <Podium entries={rows} />
          <RankingTable
            rows={rows}
            mode={mode}
            totalWeeks={weeks.filter((w) => w.status !== "draft").length}
            highlightNumber={highlightNumber}
          />
          <p className="text-xs text-muted-foreground">
            Equal votes share a position (1, 2, 2, 4) and are listed by participant number. Only approved entries from active
            participants count. Arrows compare with the ranking about an hour ago.
          </p>
        </>
      )}
    </div>
  );
}
