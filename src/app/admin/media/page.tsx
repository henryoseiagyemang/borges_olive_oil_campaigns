import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { z } from "zod";
import { History, Images } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { requireStaff } from "@/lib/authz/session";
import { getCampaignPermissions, getStaffCampaign } from "@/modules/campaigns/server/queries";
import { LibraryFilters } from "@/modules/media/components/library-filters";
import { MediaLibrary } from "@/modules/media/components/media-library";
import { getMediaLibrary, LIBRARY_PAGE_SIZE } from "@/modules/media/server/queries";
import { listFilterCampaigns } from "@/modules/participants/server/queries";
import { formatBytes } from "@/modules/submissions/lib";

export const metadata: Metadata = { title: "Media library" };

const filtersSchema = z.object({
  campaign: z.uuid().optional().catch(undefined),
  week: z.uuid().optional().catch(undefined),
  type: z.enum(["image", "video"]).optional().catch(undefined),
  status: z.enum(["approved", "pending_review", "rejected", "flagged", "all"]).catch("approved"),
  q: z.string().trim().max(80).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
});

async function Library({ searchParams }: { searchParams: PageProps<"/admin/media">["searchParams"] }) {
  await requireStaff();
  const raw = await searchParams;
  const parsed = filtersSchema.parse(raw);
  const campaigns = await listFilterCampaigns();
  const campaignId = parsed.campaign ?? campaigns[0]?.id;
  if (!campaignId) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Images />
          </EmptyMedia>
          <EmptyTitle>No campaigns yet</EmptyTitle>
          <EmptyDescription>Media from campaigns you manage appears here.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  const filters = { ...parsed, campaign: campaignId };
  const [{ weeks }, perms, library] = await Promise.all([
    getStaffCampaign(campaignId),
    getCampaignPermissions(campaignId),
    getMediaLibrary(filters),
  ]);
  const pages = Math.max(1, Math.ceil(library.total / LIBRARY_PAGE_SIZE));
  const pageHref = (page: number) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...filters, page })) if (v !== undefined && v !== "" && !(k === "page" && v === 1)) p.set(k, String(v));
    return `/admin/media?${p}`;
  };

  return (
    <div className="space-y-5">
      <LibraryFilters campaigns={campaigns} weeks={weeks.filter((w) => w.status !== "draft")} campaignId={campaignId} />
      <p className="text-sm text-muted-foreground">
        {library.total} file{library.total === 1 ? "" : "s"} · {formatBytes(library.totalBytes)}
      </p>
      {library.items.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Images />
            </EmptyMedia>
            <EmptyTitle>No files match</EmptyTitle>
            <EmptyDescription>Try another week, status or search.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <MediaLibrary
            key={JSON.stringify(filters)}
            campaignId={campaignId}
            weekId={filters.week}
            status={filters.status}
            items={library.items}
            canExport={perms.isAdmin}
          />
          {pages > 1 && (
            <div className="flex items-center justify-center gap-2 text-sm">
              {filters.page > 1 && (
                <Button asChild variant="outline" size="sm">
                  <Link href={pageHref(filters.page - 1)}>Previous</Link>
                </Button>
              )}
              <span className="tabular text-muted-foreground">
                Page {filters.page} of {pages}
              </span>
              {filters.page < pages && (
                <Button asChild variant="outline" size="sm">
                  <Link href={pageHref(filters.page + 1)}>Next</Link>
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function MediaPage({ searchParams }: PageProps<"/admin/media">) {
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Manage"
        title="Media library"
        description="Every photo and video submitted to your campaigns. Preview, download originals or export ZIP files."
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/media/exports">
              <History /> Export history
            </Link>
          </Button>
        }
      />
      <Suspense fallback={<PageSkeleton blocks={8} grid />}>
        <Library searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
