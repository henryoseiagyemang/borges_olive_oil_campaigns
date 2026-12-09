import Link from "next/link";
import type { Metadata } from "next";
import { Archive, ChevronLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { requireStaff } from "@/lib/authz/session";
import { ExportHistory } from "@/modules/media/components/export-history";
import { resumeExports } from "@/modules/media/server/downloads";
import { cleanupExpiredExports, findStalledExports } from "@/modules/media/server/export-runner";
import { listExports } from "@/modules/media/server/queries";
import { listFilterCampaigns } from "@/modules/participants/server/queries";

export const metadata: Metadata = { title: "Export history" };

export default async function ExportsPage() {
  const user = await requireStaff();
  const campaigns = await listFilterCampaigns();
  const ids = campaigns.map((c) => c.id);

  // Housekeeping on view: remove expired files, and restart any export that stalled.
  await cleanupExpiredExports();
  await resumeExports(await findStalledExports(ids));
  const rows = await listExports(ids);

  return (
    <div className="space-y-8">
      <Link href="/admin/media" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> Media library
      </Link>
      <PageHeader
        eyebrow="Media"
        title="Export history"
        description="ZIP exports requested by campaign admins. Downloads stay available for 7 days."
      />
      {rows.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Archive />
            </EmptyMedia>
            <EmptyTitle>No exports yet</EmptyTitle>
            <EmptyDescription>Start one from the media library: a selection, a whole week or the whole campaign.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ExportHistory rows={rows} currentUserId={user.id} />
      )}
    </div>
  );
}
