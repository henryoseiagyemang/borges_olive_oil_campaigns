import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireSuperAdmin } from "@/lib/authz/session";
import { UserFilters } from "@/modules/users/components/user-filters";
import { UsersTable } from "@/modules/users/components/users-table";
import { userFiltersSchema } from "@/modules/users/schemas";
import { listUsers } from "@/modules/users/server/queries";

export const metadata: Metadata = { title: "Users" };

async function Results({ searchParams }: { searchParams: PageProps<"/admin/users">["searchParams"] }) {
  await requireSuperAdmin();
  const filters = userFiltersSchema.parse(await searchParams);
  const { rows, total } = await listUsers(filters);
  return (
    <div className="space-y-5">
      <UserFilters />
      <UsersTable rows={rows} total={total} filters={filters} />
    </div>
  );
}

export default function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Administration"
        title="Users"
        description="Everyone who has signed in. Open a person to manage their roles, campaign staff access and account."
      />
      <Suspense fallback={<PageSkeleton blocks={3} />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
