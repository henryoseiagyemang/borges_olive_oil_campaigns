import Link from "next/link";
import { Suspense, ViewTransition } from "react";
import { BorgesLogo } from "@/components/brand/logo";
import { SiteBanner, SupportContact } from "@/components/shared/site-banner";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getSessionUser } from "@/lib/authz/session";
import { UserMenu } from "@/modules/auth";
import { NotificationBell } from "@/modules/notifications";
import { countMyUnread } from "@/modules/notifications/server/queries";

async function HeaderAuth() {
  const user = await getSessionUser();
  if (user) {
    const unread = await countMyUnread();
    return (
      <div className="flex items-center gap-1">
        <NotificationBell userId={user.id} initialUnread={unread} />
        <UserMenu user={user} />
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1.5">
      <Button asChild variant="ghost" size="lg">
        <Link href="/login">Sign in</Link>
      </Button>
      <Button asChild size="lg">
        <Link href="/register">Join</Link>
      </Button>
    </div>
  );
}

export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteBanner />
      <header style={{ viewTransitionName: "site-header" }} className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <BorgesLogo size={38} />
            <nav aria-label="Main" className="hidden sm:block">
              <Link href="/campaigns" className="text-sm font-medium text-muted-foreground hover:text-foreground">
                Campaigns
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Suspense fallback={<Skeleton className="h-9 w-32 rounded-lg" />}>
              <HeaderAuth />
            </Suspense>
          </div>
        </div>
      </header>
      <main className="flex-1">
        {/* Public routes crossfade briefly; admin and portal don't animate navigation. */}
        <ViewTransition default="page">{children}</ViewTransition>
      </main>
      <footer className="border-t border-border/70 bg-muted/40">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:px-6">
          <BorgesLogo size={28} />
          <div className="space-y-1 sm:text-right">
            <p>© Borges. Campaign entries remain the property of their creators.</p>
            <SupportContact />
          </div>
        </div>
      </footer>
    </>
  );
}
