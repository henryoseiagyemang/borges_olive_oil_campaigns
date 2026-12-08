import type { Metadata } from "next";
import { BadgeCheck, ShieldCheck, UserX, Users } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { requireStaff } from "@/lib/authz/session";
import { getUserStats } from "@/modules/users/server/queries";

export const metadata: Metadata = { title: "Admin overview" };

export default async function AdminOverview() {
  const user = await requireStaff();
  const stats = user.isSuperAdmin ? await getUserStats() : null;
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Overview" title="Dashboard" description="Platform health at a glance." />
      {stats && (
        <section aria-label="User statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Registered users" value={stats.total} icon={Users} tone="red" />
          <StatCard label="Verified emails" value={stats.verified} icon={BadgeCheck} tone="olive" />
          <StatCard label="Suspended" value={stats.suspended} icon={UserX} />
          <StatCard label="Super admins" value={stats.superAdmins} icon={ShieldCheck} tone="yellow" />
        </section>
      )}
    </div>
  );
}
