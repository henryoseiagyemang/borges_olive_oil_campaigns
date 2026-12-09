"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { deleteCampaign, setCampaignStatus } from "../actions";
import { CAMPAIGN_ACTION_LABEL, CAMPAIGN_STATUS, campaignActions, type CampaignAction, type CampaignStatus } from "../lib";

const CONFIRM: Record<CampaignAction, { title: string; body: string; destructive?: boolean }> = {
  publish: {
    title: "Publish this campaign?",
    body: "It becomes visible to everyone, all draft themes are published, and every member is notified. The URL slug is locked after this.",
  },
  pause: { title: "Pause the campaign?", body: "Submissions and voting stop until you resume. The schedule doesn't move while paused." },
  resume: { title: "Resume the campaign?", body: "It picks up the schedule from where the dates are now." },
  complete: { title: "End the campaign now?", body: "The campaign is marked completed before its last week ends. This can't be undone.", destructive: true },
  archive: { title: "Archive the campaign?", body: "It stays visible as a past campaign but can no longer be edited." },
  cancel: { title: "Cancel the campaign?", body: "It's hidden from the public and can't be restarted. Tell us why for the audit log.", destructive: true },
};

export function CampaignStatusActions({
  campaignId,
  status,
  canManage,
  canDelete,
}: {
  campaignId: string;
  status: CampaignStatus;
  canManage: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState<CampaignAction | "delete" | null>(null);
  const [reason, setReason] = useState("");
  const actions = canManage ? campaignActions(status) : [];
  const deletable = canDelete && (status === "draft" || status === "cancelled");

  function run(action: CampaignAction) {
    start(async () => {
      const result = await setCampaignStatus(campaignId, { action, reason: reason || undefined });
      if (!result.ok) return void toast.error(result.error.message);
      toast.success(`Campaign is now ${CAMPAIGN_STATUS[result.data as CampaignStatus]?.label.toLowerCase() ?? result.data}`);
      setOpen(null);
      setReason("");
    });
  }

  function remove() {
    start(async () => {
      const result = await deleteCampaign(campaignId);
      if (!result.ok) return void toast.error(result.error.message);
      toast.success("Campaign deleted");
      router.push("/admin/campaigns");
    });
  }

  if (actions.length === 0 && !deletable) return null;
  const confirm = open && open !== "delete" ? CONFIRM[open] : null;

  return (
    <div className="flex flex-wrap gap-2">
      {actions.map((action) => (
        <Button
          key={action}
          variant={action === "publish" || action === "resume" ? "default" : action === "cancel" ? "destructive" : "outline"}
          onClick={() => setOpen(action)}
          disabled={pending}
        >
          {CAMPAIGN_ACTION_LABEL[action]}
        </Button>
      ))}
      {deletable && (
        <Button variant="destructive" onClick={() => setOpen("delete")} disabled={pending}>
          Delete
        </Button>
      )}

      <AlertDialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{open === "delete" ? "Delete this campaign?" : confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>
              {open === "delete"
                ? "It's removed from all lists. Its audit history is kept."
                : confirm?.body}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {open === "cancel" && (
            <div className="space-y-2">
              <Label htmlFor="cancel-reason">Reason</Label>
              <Textarea id="cancel-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Keep as is</AlertDialogCancel>
            <AlertDialogAction
              variant={open === "delete" || confirm?.destructive ? "destructive" : "default"}
              disabled={pending || (open === "cancel" && reason.trim().length < 3)}
              onClick={(e) => {
                e.preventDefault();
                if (open === "delete") remove();
                else if (open) run(open);
              }}
            >
              {pending && <Spinner />}
              {open === "delete" ? "Delete campaign" : open ? CAMPAIGN_ACTION_LABEL[open] : ""}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
