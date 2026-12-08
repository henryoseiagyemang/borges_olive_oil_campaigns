import Link from "next/link";
import type { Metadata } from "next";
import { Bell, ShieldAlert, Sparkles, UserRound } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/authz/session";
import { countMyUnread } from "@/modules/notifications/server/queries";

export const metadata: Metadata = { title: "My portal" };

export default async function PortalHome() {
  const user = await requireUser("/portal");
  const unread = await countMyUnread();
  const firstName = user.profile.full_name.split(" ")[0];
  const suspended = user.profile.account_status === "suspended";

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="My portal" title={`Hello, ${firstName}`} description="Your campaigns, entries and votes in one place." />

      {suspended && (
        <div role="alert" className="flex gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <ShieldAlert className="size-5 shrink-0 text-destructive" />
          <div>
            <p className="font-semibold text-destructive">Your account is suspended</p>
            <p className="text-muted-foreground">
              You can&apos;t vote, submit entries or join campaigns. Reason: {user.profile.suspended_reason}
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card className="bg-brand-yellow text-brand-ink ring-0 sm:col-span-2 lg:col-span-1">
          <CardHeader>
            <Sparkles className="size-5" />
            <CardTitle className="font-display text-xl">Campaigns are coming</CardTitle>
            <CardDescription className="text-brand-ink/75">
              When a campaign opens for registration you&apos;ll get a notification here and can join in one tap.
            </CardDescription>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <Bell className="size-5 text-primary" />
            <CardTitle>Notifications</CardTitle>
            <CardDescription>{unread > 0 ? `${unread} unread` : "You're all caught up."}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline" size="sm"><Link href="/portal/notifications">Open</Link></Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <UserRound className="size-5 text-brand-olive" />
            <CardTitle>Profile</CardTitle>
            <CardDescription>
              {user.profile.bio ? "Your public bio is set." : "Add a short bio so voters get to know you."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline" size="sm"><Link href="/portal/profile">Edit profile</Link></Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
