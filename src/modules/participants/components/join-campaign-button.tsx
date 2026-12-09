"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { celebrate } from "@/components/motion/celebration";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Spinner } from "@/components/ui/spinner";
import { joinCampaign } from "../actions";

export function JoinCampaignButton({
  campaignId,
  title,
  terms,
  defaultOpen = false,
}: {
  campaignId: string;
  title: string;
  terms: string;
  /** Opens immediately, e.g. when arriving from a campaign's "Take part" link. */
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [accepted, setAccepted] = useState(false);
  const [pending, start] = useTransition();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Join campaign</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Join {title}</DialogTitle>
          <DialogDescription>Please read and accept the campaign terms.</DialogDescription>
        </DialogHeader>
        <ScrollArea className="bg-muted/40 max-h-72 rounded-lg border p-4">
          <p className="text-sm whitespace-pre-line">{terms || "This campaign has no additional terms."}</p>
        </ScrollArea>
        <label className="flex items-start gap-3 text-sm">
          <Checkbox checked={accepted} onCheckedChange={(v) => setAccepted(v === true)} className="mt-0.5" />I have read
          and accept the terms and conditions of {title}.
        </label>
        <DialogFooter>
          <Button
            disabled={!accepted || pending}
            onClick={() =>
              start(async () => {
                const result = await joinCampaign({ campaignId, acceptTerms: accepted });
                if (!result.ok) return void toast.error(result.error.message);
                toast.success(`You've joined ${title}`);
                celebrate();
                setOpen(false);
              })
            }
          >
            {pending && <Spinner />}
            Join campaign
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
