import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { requireUser } from "@/lib/authz/session";
import { NotificationList } from "@/modules/notifications";
import { listMyNotifications } from "@/modules/notifications/server/queries";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  await requireUser("/portal/notifications");
  const items = await listMyNotifications({ limit: 50 });
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Inbox" title="Notifications" />
      <NotificationList items={items} />
    </div>
  );
}
