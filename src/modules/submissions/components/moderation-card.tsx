"use client";

import { useTransition } from "react";
import Link from "next/link";
import { Check, Flag, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { ReasonDialog } from "@/components/shared/reason-dialog";
import { moderateEntry } from "../actions";
import type { SignedMedia, SubmissionStatus } from "../lib";
import { MediaGrid } from "./media-grid";
import { SubmissionBadge } from "./submission-badge";

export type QueueItem = {
  submission_id: string;
  campaign_title: string;
  week_number: number;
  theme_title: string;
  title: string;
  caption: string | null;
  status: SubmissionStatus;
  rejection_reason: string | null;
  submitted_at: string | null;
  participant_id: string;
  participant_number: string;
  full_name: string;
  media: SignedMedia[];
};

export function ModerationCard({ item }: { item: QueueItem }) {
  const [pending, start] = useTransition();
  const approve = () =>
    start(async () => {
      const result = await moderateEntry(item.submission_id, { to: "approved" });
      if (!result.ok) toast.error(result.error.message);
      else toast.success(`Approved: ${item.title}`);
    });

  const canApprove = item.status === "pending_review" || item.status === "flagged";
  const canReject = item.status === "pending_review" || item.status === "flagged";
  const canFlag = item.status === "pending_review" || item.status === "approved";

  return (
    <Card>
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">{item.campaign_title}</span>
          <span>·</span>
          <span>
            Week {item.week_number}: {item.theme_title}
          </span>
          <SubmissionBadge status={item.status} />
        </div>
        <div>
          <h3 className="text-lg font-semibold">{item.title}</h3>
          <p className="text-sm text-muted-foreground">
            by{" "}
            <Link href={`/admin/participants/${item.participant_id}`} className="font-medium text-foreground hover:underline">
              {item.full_name}
            </Link>{" "}
            <span className="font-mono">{item.participant_number}</span>
          </p>
        </div>
        {item.caption && <p className="text-sm whitespace-pre-line">{item.caption}</p>}
        {item.rejection_reason && <p className="text-sm text-destructive">Previous feedback: {item.rejection_reason}</p>}
      </CardHeader>
      <CardContent>
        <MediaGrid media={item.media} />
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2">
        {canApprove && (
          <Button onClick={approve} disabled={pending} className="bg-brand-olive text-white hover:bg-brand-olive/85">
            {pending ? <Spinner /> : <Check />} Approve
          </Button>
        )}
        {canReject && (
          <ReasonDialog
            trigger={
              <Button variant="outline" disabled={pending}>
                <X /> Request changes
              </Button>
            }
            title="Request changes to this entry?"
            description="The participant sees your feedback and can fix and resubmit while the week is open."
            confirmLabel="Send back"
            successMessage="Sent back to the participant"
            onConfirm={(reason) => moderateEntry(item.submission_id, { to: "rejected", reason })}
          />
        )}
        {canFlag && (
          <ReasonDialog
            trigger={
              <Button variant="ghost" disabled={pending}>
                <Flag /> Flag
              </Button>
            }
            title="Flag this entry?"
            description="It's hidden from the gallery and stops collecting votes until it's approved again. Use it for reports or content you need to check."
            confirmLabel="Flag entry"
            successMessage="Entry flagged"
            onConfirm={(reason) => moderateEntry(item.submission_id, { to: "flagged", reason })}
          />
        )}
      </CardFooter>
    </Card>
  );
}
