"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { ReasonDialog } from "@/components/shared/reason-dialog";
import { disqualifyParticipant, reinstateParticipant } from "../actions";

export function ParticipationActions({
  campaignParticipantId,
  status,
  name,
  campaignTitle,
}: {
  campaignParticipantId: string;
  status: "active" | "disqualified" | "withdrawn";
  name: string;
  campaignTitle: string;
}) {
  const [pending, start] = useTransition();

  if (status === "disqualified") {
    return (
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await reinstateParticipant(campaignParticipantId);
            if (!result.ok) toast.error(result.error.message);
            else toast.success(`${name} reinstated`);
          })
        }
      >
        {pending && <Spinner />}
        Reinstate
      </Button>
    );
  }

  return (
    <ReasonDialog
      trigger={
        <Button variant="destructive" size="sm">
          Disqualify
        </Button>
      }
      title={`Disqualify ${name} from ${campaignTitle}?`}
      description="Their votes stop counting on every leaderboard for this campaign and they can't submit or re-join. You can reinstate them later."
      confirmLabel="Disqualify"
      successMessage={`${name} disqualified`}
      onConfirm={(reason) => disqualifyParticipant(campaignParticipantId, reason)}
    />
  );
}
