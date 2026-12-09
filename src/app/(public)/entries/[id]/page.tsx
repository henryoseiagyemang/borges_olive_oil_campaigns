import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { formatInZone } from "@/lib/datetime";
import { ParticipantAvatar } from "@/modules/participants/components/participant-avatar";
import { EntryViewer } from "@/modules/gallery/components/entry-viewer";
import { mediaUrl } from "@/modules/gallery/lib";
import { getPublicEntry } from "@/modules/gallery/server/public";
import { VoteButton } from "@/modules/voting/components/vote-button";
import { VotingProvider } from "@/modules/voting/components/voting-provider";

export async function generateMetadata({ params }: PageProps<"/entries/[id]">): Promise<Metadata> {
  const { id } = await params;
  const entry = await getPublicEntry(id);
  if (!entry) notFound();
  const cover = entry.media.find((m) => m.kind === "image") ?? entry.media[0];
  const description = `${entry.participant.full_name}'s entry for week ${entry.week.week_number} of ${entry.campaign.title}: ${entry.week.theme_title}`;
  return {
    title: `${entry.title} · ${entry.participant.full_name}`,
    description,
    openGraph: { title: entry.title, description, images: cover ? [mediaUrl(cover.id, "thumb")] : undefined },
  };
}

async function Entry({ params }: { params: PageProps<"/entries/[id]">["params"] }) {
  const { id } = await params;
  const entry = await getPublicEntry(id);
  if (!entry) notFound();

  return (
    <div className="space-y-6">
      <Link
        href={`/campaigns/${entry.campaign.slug}/gallery`}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" /> {entry.campaign.title} gallery
      </Link>
      <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        <EntryViewer entry={entry} morphName={`entry-${entry.id}`} />
        <aside className="space-y-6">
          <div className="space-y-2">
            <h1 className="text-3xl leading-tight font-semibold sm:text-4xl">{entry.title}</h1>
            <p className="text-sm text-muted-foreground">
              Week {entry.week.week_number} · <span className="font-medium text-foreground">{entry.week.theme_title}</span>
            </p>
            {entry.caption && <p className="whitespace-pre-line text-pretty">{entry.caption}</p>}
            <p className="text-sm text-muted-foreground">
              Shared {formatInZone(entry.approved_at, entry.campaign.timezone)}
            </p>
          </div>
          <VotingProvider submissionIds={[entry.id]}>
            <VoteButton
              submissionId={entry.id}
              votingOpen={entry.campaign.status === "active" && entry.week.status === "voting"}
              size="lg"
              className="h-11 w-full text-base"
            />
          </VotingProvider>
          <Link
            href={`/p/${entry.participant.participant_number}`}
            className="flex items-center gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-muted/50"
          >
            <ParticipantAvatar name={entry.participant.full_name} path={entry.participant.avatar_path} className="size-12" />
            <span>
              <span className="block font-semibold">{entry.participant.full_name}</span>
              <span className="block font-mono text-sm text-muted-foreground">{entry.participant.participant_number}</span>
            </span>
          </Link>
          <Button asChild variant="outline" className="w-full">
            <Link href={`/campaigns/${entry.campaign.slug}/gallery`}>See more entries</Link>
          </Button>
        </aside>
      </div>
    </div>
  );
}

export default function EntryPage({ params }: PageProps<"/entries/[id]">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <Suspense fallback={<PageSkeleton blocks={2} />}>
        <Entry params={params} />
      </Suspense>
    </div>
  );
}
