import Link from "next/link";
import { Suspense, ViewTransition } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Images, Play } from "lucide-react";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { formatDate } from "@/lib/format";
import { CampaignStatusBadge } from "@/modules/campaigns/components/badges";
import type { CampaignStatus } from "@/modules/campaigns/lib";
import { ParticipantAvatar } from "@/modules/participants/components/participant-avatar";
import { mediaUrl } from "@/modules/gallery/lib";
import { getPublicParticipant } from "@/modules/gallery/server/public";

export async function generateMetadata({ params }: PageProps<"/p/[number]">): Promise<Metadata> {
  const { number } = await params;
  const p = await getPublicParticipant(number);
  if (!p) notFound();
  return { title: `${p.full_name} (${p.participant_number})`, description: p.bio ?? `${p.full_name}'s entries on Borges Campaigns.` };
}

async function Profile({ params }: { params: PageProps<"/p/[number]">["params"] }) {
  const { number } = await params;
  const p = await getPublicParticipant(number);
  if (!p) notFound();

  return (
    <div className="space-y-10">
      <header className="flex flex-col gap-6 sm:flex-row sm:items-center">
        <ParticipantAvatar name={p.full_name} path={p.avatar_path} className="size-24 text-2xl ring-4 ring-brand-yellow" />
        <div className="space-y-2">
          <p className="font-mono text-sm text-muted-foreground">{p.participant_number}</p>
          <h1 className="text-4xl font-semibold">{p.full_name}</h1>
          {p.bio && <p className="max-w-2xl text-pretty text-muted-foreground">{p.bio}</p>}
          <p className="text-sm text-muted-foreground">Taking part since {formatDate(p.registered_at, "MMMM yyyy")}</p>
        </div>
      </header>

      {p.campaigns.length > 0 && (
        <section aria-labelledby="campaigns" className="space-y-3">
          <h2 id="campaigns" className="text-xl font-semibold">Campaigns</h2>
          <ul className="flex flex-wrap gap-2">
            {p.campaigns.map((c) => (
              <li key={c.id}>
                <Link href={`/campaigns/${c.slug}`} className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-sm hover:bg-muted">
                  {c.title} <CampaignStatusBadge status={c.status as CampaignStatus} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="entries" className="space-y-4">
        <h2 id="entries" className="text-xl font-semibold">Entries</h2>
        {p.entries.length === 0 ? (
          <Empty className="border border-dashed bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Images />
              </EmptyMedia>
              <EmptyTitle>No published entries yet</EmptyTitle>
              <EmptyDescription>Approved entries will appear here.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {p.entries.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/entries/${e.id}`}
                  className="group lift block overflow-hidden rounded-2xl border bg-card focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <div className="relative aspect-[4/5] overflow-hidden bg-muted">
                    {e.cover_media_id && (
                      <ViewTransition name={`entry-${e.id}`} share="morph" default="none">
                        {/* eslint-disable-next-line @next/next/no-img-element -- /media redirects to a short-lived signed URL */}
                        <img
                          src={mediaUrl(e.cover_media_id, "thumb")}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="lift-media size-full object-cover"
                        />
                      </ViewTransition>
                    )}
                    {e.cover_kind === "video" && (
                      <span className="absolute inset-0 flex items-center justify-center">
                        <span className="flex size-11 items-center justify-center rounded-full bg-black/55 text-white">
                          <Play className="ml-0.5 size-5 fill-current" />
                        </span>
                      </span>
                    )}
                  </div>
                  <div className="p-3">
                    <p className="truncate text-sm font-semibold group-hover:underline">{e.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {e.campaign_title} · Week {e.week_number}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function ParticipantProfilePage({ params }: PageProps<"/p/[number]">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <Suspense fallback={<PageSkeleton blocks={4} grid />}>
        <Profile params={params} />
      </Suspense>
    </div>
  );
}
