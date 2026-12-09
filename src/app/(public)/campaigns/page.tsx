import type { Metadata } from "next";
import { Trophy } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { CampaignCard } from "@/modules/campaigns/components/public-campaign";
import { getPublicCampaigns, type PublicCampaign } from "@/modules/campaigns/server/public";

export const metadata: Metadata = {
  title: "Campaigns",
  description: "Live, upcoming and past Borges creative campaigns.",
};

const GROUPS: { title: string; match: (c: PublicCampaign) => boolean }[] = [
  { title: "Happening now", match: (c) => c.status === "active" || c.status === "paused" },
  { title: "Coming soon", match: (c) => c.status === "published" || c.status === "upcoming" },
  { title: "Past campaigns", match: (c) => c.status === "completed" || c.status === "archived" },
];

export default async function CampaignsIndexPage() {
  const campaigns = await getPublicCampaigns();
  return (
    <div className="mx-auto max-w-7xl space-y-12 px-4 py-12 sm:px-6">
      <PageHeader eyebrow="Borges Campaigns" title="Campaigns" description="Pick a campaign to see this week's theme, the entries and the leaderboard." />
      {campaigns.length === 0 ? (
        <Empty className="border border-dashed bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Trophy />
            </EmptyMedia>
            <EmptyTitle>No campaigns yet</EmptyTitle>
            <EmptyDescription>The first campaign will appear here as soon as it&apos;s announced.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        GROUPS.map(({ title, match }) => {
          const items = campaigns.filter(match);
          if (items.length === 0) return null;
          return (
            <section key={title} className="space-y-5" aria-label={title}>
              <h2 className="text-2xl font-semibold">{title}</h2>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((c) => (
                  <CampaignCard key={c.id} campaign={c} />
                ))}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
