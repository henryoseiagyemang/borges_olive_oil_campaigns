"use client";

import { useTransition } from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { celebrate } from "@/components/motion/celebration";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { submitEntry, withdrawEntry } from "../actions";
import type { SubmissionStatus } from "../lib";

export function EntryActions({
  submissionId,
  status,
  mediaCount,
  windowOpen,
}: {
  submissionId: string;
  status: SubmissionStatus;
  mediaCount: number;
  windowOpen: boolean;
}) {
  const [pending, start] = useTransition();
  const canSubmit = (status === "draft" || status === "rejected") && windowOpen;
  const canWithdraw = status === "draft" || status === "pending_review" || status === "rejected";

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canSubmit && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button size="lg" disabled={pending || mediaCount === 0}>
              <Send /> {status === "rejected" ? "Resubmit for review" : "Submit for review"}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Submit your entry?</AlertDialogTitle>
              <AlertDialogDescription>
                The campaign team will review it. You can&apos;t change it while it&apos;s in review; once approved it
                goes live in the gallery.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep editing</AlertDialogCancel>
              <AlertDialogAction
                onClick={() =>
                  start(async () => {
                    const result = await submitEntry(submissionId);
                    if (!result.ok) toast.error(result.error.message);
                    else {
                      toast.success("Submitted! We'll notify you when it's reviewed.");
                      celebrate();
                    }
                  })
                }
              >
                Submit
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {canWithdraw && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" disabled={pending}>
              {pending && <Spinner />}
              Withdraw entry
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Withdraw this entry?</AlertDialogTitle>
              <AlertDialogDescription>
                It won&apos;t be reviewed or shown. You can start it again while the week is open.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep it</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() =>
                  start(async () => {
                    const result = await withdrawEntry(submissionId);
                    if (!result.ok) toast.error(result.error.message);
                    else toast.success("Entry withdrawn");
                  })
                }
              >
                Withdraw
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {canSubmit && mediaCount === 0 && (
        <p className="text-muted-foreground text-sm">Add at least one photo or video to submit.</p>
      )}
    </div>
  );
}
