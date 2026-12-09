import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Settings } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/authz/session";
import { cn } from "@/lib/utils";
import { NotificationList } from "@/modules/notifications";
import { listMyNotifications } from "@/modules/notifications/server/queries";

export const metadata: Metadata = { title: "Notifications" };

async function List({ searchParams }: { searchParams: PageProps<"/portal/notifications">["searchParams"] }) {
  await requireUser("/portal/notifications");
  const { filter } = await searchParams;
  const unreadOnly = filter === "unread";
  const items = await listMyNotifications({ limit: 100, unreadOnly });
  const tab = (active: boolean) =>
    cn("rounded-md px-3 py-1.5 text-sm font-medium", active ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground");
  return (
    <div className="space-y-4">
      <nav aria-label="Filter" className="flex w-fit gap-1 rounded-lg bg-muted p-1">
        <Link href="/portal/notifications" className={tab(!unreadOnly)} aria-current={!unreadOnly ? "page" : undefined}>
          All
        </Link>
        <Link href="/portal/notifications?filter=unread" className={tab(unreadOnly)} aria-current={unreadOnly ? "page" : undefined}>
          Unread
        </Link>
      </nav>
      <NotificationList key={String(unreadOnly)} items={items} unreadOnly={unreadOnly} />
    </div>
  );
}

export default function NotificationsPage({ searchParams }: PageProps<"/portal/notifications">) {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/portal/notifications/preferences">
              <Settings /> Settings
            </Link>
          </Button>
        }
      />
      <Suspense fallback={<PageSkeleton blocks={4} />}>
        <List searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
