import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getOverallLeaderboard } from "../server/queries";
import { Podium } from "./podium";

/** Overall top three for a campaign, with a link to the full leaderboard. Renders nothing before any rankings. */
export async function TopThree({ campaignId, slug, title }: { campaignId: string; slug: string; title: string }) {
  const rows = await getOverallLeaderboard(campaignId);
  if (rows.length === 0) return null;
  return (
    <section aria-label={`${title} leaderboard`} className="space-y-6 rounded-3xl bg-muted/50 p-6 sm:p-10">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">{title}</p>
          <h2 className="text-3xl font-semibold">Leading the way</h2>
        </div>
        <Link href={`/campaigns/${slug}/leaderboard`} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          Full leaderboard <ArrowRight className="size-4" />
        </Link>
      </div>
      <Podium entries={rows} />
    </section>
  );
}
