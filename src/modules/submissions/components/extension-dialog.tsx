"use client";

import { useState, useTransition } from "react";
import { Clock } from "lucide-react";
import { toast } from "sonner";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { grantExtension } from "../actions";

const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

/** Gives one participant extra time to submit for one week. */
export function ExtensionDialog({
  campaignParticipantId,
  name,
  weeks,
}: {
  campaignParticipantId: string;
  name: string;
  weeks: { id: string; week_number: number; theme_title: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [weekId, setWeekId] = useState(weeks[0]?.id ?? "");
  const [hours, setHours] = useState(24);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  if (weeks.length === 0) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Clock /> Extend deadline
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Give {name} extra time</DialogTitle>
          <DialogDescription>Lets them create or fix an entry after the week&apos;s deadline. They&apos;re notified.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="ext-week">Week</Label>
            <select id="ext-week" className={selectClass} value={weekId} onChange={(e) => setWeekId(e.target.value)}>
              {weeks.map((w) => (
                <option key={w.id} value={w.id}>
                  Week {w.week_number}: {w.theme_title}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="ext-hours">Hours from now</Label>
            <Input id="ext-hours" type="number" min={1} max={336} value={hours} onChange={(e) => setHours(Number(e.target.value))} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ext-reason">Reason</Label>
            <Textarea id="ext-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={pending || reason.trim().length < 3 || !weekId || hours < 1}
            onClick={() =>
              start(async () => {
                const result = await grantExtension({ weekId, campaignParticipantId, hours, reason });
                if (!result.ok) return void toast.error(result.error.message);
                toast.success(`${name} has ${hours} more hour${hours === 1 ? "" : "s"}`);
                setOpen(false);
                setReason("");
              })
            }
          >
            {pending && <Spinner />}
            Grant extension
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
