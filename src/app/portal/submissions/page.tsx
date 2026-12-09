import Link from "next/link";
import type { Metadata } from "next";
import { Film, Images } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { requireUser } from "@/lib/authz/session";
import { SubmissionBadge } from "@/modules/submissions/components/submission-badge";
import { listMySubmissions } from "@/modules/submissions/server/queries";

export const metadata: Metadata = { title: "My entries" };

export default async function MySubmissionsPage() {
  await requireUser("/portal/submissions");
  const entries = await listMySubmissions();

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="My entries" title="My entries" description="Every entry you've started, with its review status and feedback." />
      {entries.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Images />
            </EmptyMedia>
            <EmptyTitle>No entries yet</EmptyTitle>
            <EmptyDescription>When a week is open, start your entry from the Submit page.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link href="/portal/submit">Submit an entry</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map((e) => (
            <li key={e.id}>
              <Link
                href={`/portal/submissions/${e.id}`}
                className="group block overflow-hidden rounded-xl border bg-card transition-shadow hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <div className="relative flex aspect-[4/3] items-center justify-center bg-muted">
                  {e.cover?.thumbUrl || (e.cover?.kind === "image" && e.cover.url) ? (
                    // eslint-disable-next-line @next/next/no-img-element -- signed URL from private storage
                    <img src={e.cover.thumbUrl ?? e.cover.url ?? ""} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                  ) : e.cover?.kind === "video" ? (
                    <Film className="size-8 text-muted-foreground" />
                  ) : (
                    <Images className="size-8 text-muted-foreground" />
                  )}
                  <div className="absolute top-2 left-2">
                    <SubmissionBadge status={e.status} />
                  </div>
                </div>
                <div className="space-y-1 p-4">
                  <p className="font-semibold group-hover:underline">{e.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {e.campaigns?.title} · Week {e.campaign_weeks?.week_number} · {e.mediaCount} file{e.mediaCount === 1 ? "" : "s"}
                  </p>
                  {e.status === "rejected" && e.rejection_reason && (
                    <p className="line-clamp-2 text-sm text-destructive">Feedback: {e.rejection_reason}</p>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
