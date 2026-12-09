import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireStaff } from "@/lib/authz/session";
import { AuditFilters } from "@/modules/users/components/audit-filters";
import { AuditList } from "@/modules/users/components/audit-list";
import { auditFiltersSchema } from "@/modules/users/schemas";
import { listAuditCampaigns, listAuditLogs } from "@/modules/users/server/queries";
import { getServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Audit log" };

async function Feed({ searchParams }: { searchParams: PageProps<"/admin/audit">["searchParams"] }) {
  const user = await requireStaff();
  const campaigns = await listAuditCampaigns(user.isSuperAdmin, user.id);
  // Moderators have no audit access; campaign admins see their campaigns.
  if (!user.isSuperAdmin && campaigns.length === 0) redirect("/admin?denied=audit");

  const filters = auditFiltersSchema.parse(await searchParams);
  const { rows, hasMore } = await listAuditLogs(filters);

  let userName: string | null = null;
  if (filters.user) {
    const found = rows.find((r) => r.subject_id === filters.user || r.actor_id === filters.user);
    userName = found ? (found.subject_id === filters.user ? found.subject_name : found.actor_name) : null;
    if (!userName && user.isSuperAdmin) {
      const supabase = await getServerSupabase();
      const { data } = await supabase.from("profiles").select("full_name").eq("id", filters.user).maybeSingle();
      userName = data?.full_name ?? null;
    }
  }

  return (
    <div className="space-y-5">
      <AuditFilters campaigns={campaigns} userName={userName} />
      <AuditList
        rows={rows}
        hasMore={hasMore}
        basePath="/admin/audit"
        params={{ campaign: filters.campaign, action: filters.action, user: filters.user, before: filters.before }}
        showCampaign={!filters.campaign}
      />
    </div>
  );
}

export default function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Administration"
        title="Audit log"
        description="Who changed what, and when. Entries can't be edited or deleted."
      />
      <Suspense fallback={<PageSkeleton blocks={3} />}>
        <Feed searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
