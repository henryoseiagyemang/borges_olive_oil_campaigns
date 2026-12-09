import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { ClientOnly } from "@/components/shared/client-only";
import { requireSuperAdmin } from "@/lib/authz/session";
import { formatDateTime } from "@/lib/format";
import { SettingsForm } from "@/modules/users/components/settings-form";
import { getAdminSettings } from "@/modules/users/server/queries";

export const metadata: Metadata = { title: "Platform settings" };

const text = (v: unknown) => (typeof v === "string" ? v : "");

async function Settings() {
  await requireSuperAdmin();
  const rows = await getAdminSettings();
  const value = (key: string) => rows.find((r) => r.key === key)?.value;
  const channels = Array.isArray(value("notification_channels")) ? (value("notification_channels") as string[]) : [];
  const lastChange = rows.map((r) => r.updated_at).sort().at(-1);

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
      <Card>
        <CardHeader>
          <CardTitle>Site-wide settings</CardTitle>
          <CardDescription>
            Changes apply immediately and are recorded in the audit log.
            {lastChange && <> Last changed {formatDateTime(lastChange)}.</>}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ClientOnly fallback={<PageSkeleton blocks={1} />}>
            <SettingsForm
              initial={{
                support_email: text(value("support_email")),
                default_timezone: text(value("default_timezone")) || "UTC",
                maintenance_banner: text(value("maintenance_banner")),
              }}
            />
          </ClientOnly>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Notification channels</CardTitle>
          <CardDescription>Managed by the deployment: a channel is only switched on once its delivery service is running.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {(["in_app", "email", "sms"] as const).map((c) => (
            <div key={c} className="flex items-center justify-between rounded-lg border px-3 py-2">
              <span>{c === "in_app" ? "In-app" : c === "email" ? "Email" : "SMS"}</span>
              <span className={channels.includes(c) ? "font-medium text-brand-olive" : "text-muted-foreground"}>
                {channels.includes(c) ? "On" : "Not set up"}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Administration" title="Platform settings" description="Contact details, defaults and the site banner." />
      <Suspense fallback={<PageSkeleton blocks={2} />}>
        <Settings />
      </Suspense>
    </div>
  );
}
