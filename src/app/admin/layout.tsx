import { Suspense } from "react";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { requireStaff } from "@/lib/authz/session";
import { UserMenu } from "@/modules/auth";
import { countMyUnread } from "@/modules/notifications/server/queries";
import { NotificationBell } from "@/modules/notifications";
import { countPendingReviews } from "@/modules/submissions/server/queries";
import { isCampaignAdminAnywhere } from "@/modules/users/server/queries";
import { AdminSidebar } from "./admin-sidebar";

async function AdminShell({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  const [unread, pendingReviews, canViewAudit] = await Promise.all([
    countMyUnread(),
    countPendingReviews(),
    user.isSuperAdmin ? true : isCampaignAdminAnywhere(user.id),
  ]);
  return (
    <SidebarProvider>
      <AdminSidebar isSuperAdmin={user.isSuperAdmin} canViewAudit={canViewAudit} pendingReviews={pendingReviews} />
      <SidebarInset>
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur-md">
          <SidebarTrigger />
          <Separator orientation="vertical" className="mx-1 h-5" />
          <span className="text-sm font-medium text-muted-foreground">Admin</span>
          <div className="ml-auto flex items-center gap-1">
            <NotificationBell userId={user.id} initialUnread={unread} />
            <ThemeToggle />
            <UserMenu user={user} />
          </div>
        </header>
        <div className="flex-1 p-4 sm:p-6 lg:p-8">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh">
          <Skeleton className="hidden w-64 rounded-none md:block" />
          <div className="flex-1 space-y-4 p-8">
            <Skeleton className="h-10 w-56" />
            <Skeleton className="h-32 w-full" />
          </div>
        </div>
      }
    >
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}
