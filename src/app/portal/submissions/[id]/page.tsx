import Link from "next/link";
import type { Metadata } from "next";
import { ChevronLeft, MessageSquareWarning } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/authz/session";
import { formatDateTimeInZone } from "@/lib/datetime";
import { formatDateTime } from "@/lib/format";
import { EntryActions } from "@/modules/submissions/components/entry-actions";
import { EntryForm } from "@/modules/submissions/components/entry-form";
import { MediaGrid } from "@/modules/submissions/components/media-grid";
import { MediaUploader } from "@/modules/submissions/components/media-uploader";
import { SubmissionBadge } from "@/modules/submissions/components/submission-badge";
import { editableStatuses, SUBMISSION_STATUS } from "@/modules/submissions/lib";
import { getMyEntry } from "@/modules/submissions/server/queries";

export const metadata: Metadata = { title: "My entry" };

export default async function EntryPage({ params }: PageProps<"/portal/submissions/[id]">) {
  const { id } = await params;
  await requireUser(`/portal/submissions/${id}`);
  const entry = await getMyEntry(id);
  const week = entry.campaign_weeks!;
  const campaign = entry.campaigns!;
  const editable = editableStatuses.includes(entry.status) && entry.windowOpen;
  const images = entry.media.filter((m) => m.kind === "image").length;
  const videos = entry.media.filter((m) => m.kind === "video").length;

  return (
    <div className="space-y-8">
      <Link href="/portal/submissions" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> My entries
      </Link>

      <div className="space-y-2">
        <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
          {campaign.title} · Week {week.week_number}: {week.theme_title}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-semibold">{entry.title}</h1>
          <SubmissionBadge status={entry.status} />
        </div>
        <p className="text-sm text-muted-foreground">
          {SUBMISSION_STATUS[entry.status].help}
          {editableStatuses.includes(entry.status) &&
            (entry.windowOpen
              ? ` Deadline: ${formatDateTimeInZone(week.submission_deadline, campaign.timezone)}.`
              : " Submissions for this week have closed.")}
        </p>
      </div>

      {entry.status === "rejected" && entry.rejection_reason && (
        <div role="alert" className="flex gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <MessageSquareWarning className="size-5 shrink-0 text-destructive" />
          <div>
            <p className="font-semibold">Feedback from the campaign team</p>
            <p>{entry.rejection_reason}</p>
          </div>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Your photos and videos</CardTitle>
              <CardDescription>
                {week.allowed_media.includes("image") && `Up to ${week.max_images} photos. `}
                {week.allowed_media.includes("video") && `Up to ${week.max_videos} video${week.max_videos === 1 ? "" : "s"}, ${week.max_video_seconds} seconds max.`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <MediaGrid media={entry.media} submissionId={entry.id} editable={editable} />
              {editable && (
                <MediaUploader
                  submissionId={entry.id}
                  objectPrefix={`${entry.campaign_id}/${entry.campaign_week_id}/${entry.campaign_participant_id}/${entry.id}`}
                  rules={{
                    allowedMedia: week.allowed_media,
                    maxImages: week.max_images,
                    maxVideos: week.max_videos,
                    maxFileSizeMb: Math.min(week.max_file_size_mb, 50),
                    maxVideoSeconds: week.max_video_seconds,
                  }}
                  counts={{ images, videos }}
                />
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent>
              <EntryForm submissionId={entry.id} defaults={{ title: entry.title, caption: entry.caption ?? "" }} disabled={!editable} />
            </CardContent>
          </Card>
          <EntryActions submissionId={entry.id} status={entry.status} mediaCount={entry.media.length} windowOpen={entry.windowOpen} />
        </div>

        <div className="space-y-6">
          {week.theme_instructions && (
            <Card>
              <CardHeader>
                <CardTitle>Theme instructions</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm whitespace-pre-line">{week.theme_instructions}</p>
              </CardContent>
            </Card>
          )}
          {entry.history.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>History</CardTitle>
              </CardHeader>
              <CardContent>
                <ol className="space-y-3 text-sm">
                  {entry.history.map((h) => (
                    <li key={h.id}>
                      <SubmissionBadge status={h.to_status} />
                      {h.reason && <p className="mt-1 text-muted-foreground">{h.reason}</p>}
                      <p className="mt-0.5 text-xs text-muted-foreground">{formatDateTime(h.created_at)}</p>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
