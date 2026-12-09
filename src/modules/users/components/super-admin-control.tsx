"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, ShieldOff } from "lucide-react";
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { setSuperAdmin } from "../server/actions";

export function SuperAdminControl({
  userId,
  name,
  isSuperAdmin,
  isSelf,
  isLastSuperAdmin,
  canGrant,
}: {
  userId: string;
  name: string;
  isSuperAdmin: boolean;
  isSelf: boolean;
  isLastSuperAdmin: boolean;
  /** Suspended accounts can't be promoted. */
  canGrant: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const grant = !isSuperAdmin;

  if (isSuperAdmin && isLastSuperAdmin) {
    return <p className="text-sm text-muted-foreground">The only super admin. Make someone else a super admin before removing this role.</p>;
  }
  if (grant && !canGrant) {
    return <p className="text-sm text-muted-foreground">Reinstate the account before making them a super admin.</p>;
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant={grant ? "default" : "outline"}>
          {grant ? <ShieldCheck /> : <ShieldOff />}
          {grant ? "Make super admin" : isSelf ? "Give up super admin" : "Remove super admin"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {grant ? `Make ${name} a super admin?` : isSelf ? "Give up your super admin role?" : `Remove ${name}'s super admin role?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {grant
              ? "Super admins can manage every campaign, user and platform setting, including other super admins. The change applies on their next page load and they'll be notified."
              : isSelf
                ? "You'll lose access to users, settings and campaigns you aren't staff on as soon as this saves."
                : "They keep any campaign roles they hold. The change applies on their next page load and they'll be notified."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant={grant ? "default" : "destructive"}
            disabled={pending}
            onClick={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await setSuperAdmin({ userId, grant });
                if (!r.ok) {
                  toast.error(r.error.message);
                  return;
                }
                setOpen(false);
                toast.success(grant ? `${name} is now a super admin` : "Super admin role removed");
                if (isSelf) router.push("/admin");
              });
            }}
          >
            {pending && <Spinner />}
            {grant ? "Make super admin" : "Remove role"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
