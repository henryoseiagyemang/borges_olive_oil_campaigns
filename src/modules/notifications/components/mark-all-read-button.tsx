"use client";

import { useTransition } from "react";
import { CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { markNotificationsRead } from "../actions";

export function MarkAllReadButton() {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await markNotificationsRead();
          if (!result.ok) toast.error(result.error.message);
        })
      }
    >
      <CheckCheck /> Mark all as read
    </Button>
  );
}
