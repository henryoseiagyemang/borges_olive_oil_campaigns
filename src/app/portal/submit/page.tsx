import Link from "next/link";
import type { Metadata } from "next";
import { Camera, Clock, Upload, Video } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { requireUser } from "@/lib/authz/session";
import { formatDateTimeInZone } from "@/lib/datetime";
import { Countdown } from "@/modules/campaigns/components/countdown";
import { getMyParticipant } from "@/modules/participants/server/queries";
import { EntryForm } from "@/modules/submissions/components/entry-form";
import { SubmissionBadge } from "@/modules/submissions/components/submission-badge";
import { listSubmittableWeeks } from "@/modules/submissions/server/queries";

export const metadata: Metadata = { title: "Submit an entry" };

export default async function SubmitPage() {
  await requireUser("/portal/submit");
  const participant = await getMyParticipant();
  const weeks = participant ? await listSubmittableWeeks() : [];

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Submit" title="Submit an entry" description="Pick this week's theme, add your photos or videos and send them for review." />

      {weeks.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Upload />
            </EmptyMedia>
            <EmptyTitle>Nothing to submit right now</EmptyTitle>
            <EmptyDescription>
              {participant
                ? "None of your campaigns has a week open for submissions. We'll notify you when the next theme goes live."
                : "Become a participant and join a campaign to start submitting."}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild variant="outline">
              <Link href={participant ? "/portal/campaigns" : "/portal/become-participant"}>
                {participant ? "See campaigns" : "Become a participant"}
              </Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="space-y-6">
          {weeks.map(({ campaign, week, deadline, entry }) => (
            <Card key={week.id}>
              <CardHeader className="space-y-2">
                <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
                  {campaign.title} · Week {week.week_number}
                </p>
                <CardTitle className="text-2xl">{week.theme_title}</CardTitle>
                {week.theme_description && <CardDescription>{week.theme_description}</CardDescription>}
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="size-4" /> Due {formatDateTimeInZone(deadline, campaign.timezone)} ·{" "}
                    <Countdown to={deadline} prefix="closes in" />
                  </span>
                  {week.allowed_media.includes("image") && (
                    <span className="inline-flex items-center gap-1.5">
                      <Camera className="size-4" /> up to {week.max_images} photos
                    </span>
                  )}
                  {week.allowed_media.includes("video") && (
                    <span className="inline-flex items-center gap-1.5">
                      <Video className="size-4" /> up to {week.max_videos} video{week.max_videos === 1 ? "" : "s"}, {week.max_video_seconds}s max
                    </span>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {entry && entry.status !== "withdrawn" ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/60 p-4">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{entry.title}</span>
                      <SubmissionBadge status={entry.status} />
                    </div>
                    <Button asChild>
                      <Link href={`/portal/submissions/${entry.id}`}>
                        {entry.status === "draft" || entry.status === "rejected" ? "Continue entry" : "View entry"}
                      </Link>
                    </Button>
                  </div>
                ) : (
                  <div className="max-w-xl">
                    <EntryForm weekId={week.id} />
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
