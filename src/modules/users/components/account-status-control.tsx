"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { ReasonDialog } from "@/components/shared/reason-dialog";
import { setAccountStatus } from "../server/actions";

export function AccountStatusControl({
  userId,
  name,
  status,
}: {
  userId: string;
  name: string;
  status: "active" | "suspended";
}) {
  const [pending, start] = useTransition();

  if (status === "suspended") {
    return (
      <Button
        variant="outline"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await setAccountStatus({ userId, status: "active" });
            if (!result.ok) toast.error(result.error.message);
            else toast.success(`${name}'s account reinstated`);
          })
        }
      >
        {pending && <Spinner />}
        Reinstate account
      </Button>
    );
  }

  return (
    <ReasonDialog
      trigger={<Button variant="destructive">Suspend account</Button>}
      title={`Suspend ${name}?`}
      description="They're signed out everywhere and can't sign in, vote, submit or join campaigns until reinstated. This applies across all campaigns."
      confirmLabel="Suspend account"
      successMessage={`${name}'s account suspended`}
      onConfirm={(reason) => setAccountStatus({ userId, status: "suspended", reason })}
    />
  );
}
