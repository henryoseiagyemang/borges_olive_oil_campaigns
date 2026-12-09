import Link from "next/link";
import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { requireUser } from "@/lib/authz/session";
import { PreferencesForm } from "@/modules/notifications/components/preferences-form";
import { getMutedTypes } from "@/modules/notifications/server/queries";

export const metadata: Metadata = { title: "Notification settings" };

export default async function NotificationPreferencesPage() {
  const user = await requireUser("/portal/notifications/preferences");
  const muted = await getMutedTypes();
  return (
    <div className="space-y-6">
      <Link href="/portal/notifications" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> Notifications
      </Link>
      <PageHeader eyebrow="Settings" title="Notification settings" description="Choose which updates you want to receive." />
      <div className="max-w-2xl">
        <PreferencesForm muted={muted} isStaff={user.isStaff} />
      </div>
    </div>
  );
}
