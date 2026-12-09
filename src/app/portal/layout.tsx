import { Suspense } from "react";
import { BorgesLogo } from "@/components/brand/logo";
import { SiteBanner } from "@/components/shared/site-banner";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/authz/session";
import { UserMenu } from "@/modules/auth";
import { countMyUnread } from "@/modules/notifications/server/queries";
import { NotificationBell } from "@/modules/notifications";
import { PortalNav } from "./portal-nav";

async function PortalShell({ children }: { children: React.ReactNode }) {
  const user = await requireUser("/portal");
  const unread = await countMyUnread();
  return (
    <>
      <SiteBanner />
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <BorgesLogo size={36} />
          <div className="flex items-center gap-1">
            <NotificationBell userId={user.id} initialUnread={unread} />
            <ThemeToggle />
            <UserMenu user={user} />
          </div>
        </div>
      </header>
      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-4 py-6 sm:px-6 md:grid-cols-[200px_1fr] md:py-10">
        <aside className="md:sticky md:top-24 md:self-start">
          <PortalNav unread={unread} />
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </>
  );
}

function PortalSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-10 sm:px-6">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

export default function PortalLayout({ children }: LayoutProps<"/portal">) {
  return (
    <Suspense fallback={<PortalSkeleton />}>
      <PortalShell>{children}</PortalShell>
    </Suspense>
  );
}
