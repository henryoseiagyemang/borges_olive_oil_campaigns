import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { z } from "zod";
import { notFound } from "next/navigation";
import { ChevronLeft, Mail, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireSuperAdmin } from "@/lib/authz/session";
import { formatDate, formatDateTime } from "@/lib/format";
import { PARTICIPATION_LABEL, PARTICIPATION_TONE } from "@/modules/participants/components/participants-table";
import { ParticipantAvatar } from "@/modules/participants/components/participant-avatar";
import { AccountStatusControl } from "@/modules/users/components/account-status-control";
import { AuditList } from "@/modules/users/components/audit-list";
import { SuperAdminControl } from "@/modules/users/components/super-admin-control";
import { getUserDetail, listAuditLogs } from "@/modules/users/server/queries";

export const metadata: Metadata = { title: "User" };

async function UserDetail({ params }: { params: PageProps<"/admin/users/[id]">["params"] }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const viewer = await requireSuperAdmin();
  const [user, activity] = await Promise.all([getUserDetail(id), listAuditLogs({ user: id }, 10)]);
  const isSelf = viewer.id === user.id;

  return (
    <div className="space-y-8">
      <Link href="/admin/users" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> All users
      </Link>

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-center gap-5">
          <ParticipantAvatar name={user.full_name} path={user.avatar_path} className="size-20 text-lg" />
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-3xl font-semibold">{user.full_name}</h1>
              {isSelf && <StatusBadge tone="neutral">You</StatusBadge>}
              {user.account_status === "suspended" ? (
                <StatusBadge tone="danger">Suspended</StatusBadge>
              ) : (
                <StatusBadge tone="success">Active account</StatusBadge>
              )}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="size-4" /> {user.email}
              </span>
              {user.phone && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="size-4" /> {user.phone}
                </span>
              )}
              <span>Joined {formatDate(user.created_at)}</span>
            </div>
          </div>
        </div>
        {!isSelf && <AccountStatusControl userId={user.id} name={user.full_name} status={user.account_status} />}
      </div>

      {user.account_status === "suspended" && user.suspended_reason && (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
          Suspended {user.suspended_at ? formatDateTime(user.suspended_at) : ""}: {user.suspended_reason}
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Super admin</CardTitle>
            <CardDescription>
              {user.is_super_admin
                ? "Has full access to every campaign, user and platform setting."
                : "Not a super admin. Super admins manage every campaign, user and setting."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <SuperAdminControl
              userId={user.id}
              name={user.full_name}
              isSuperAdmin={user.is_super_admin}
              isSelf={isSelf}
              isLastSuperAdmin={user.is_super_admin && user.super_admin_count <= 1}
              canGrant={user.account_status === "active"}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Campaign staff</CardTitle>
            <CardDescription>
              Roles are given per campaign on each campaign&apos;s Staff tab, using this person&apos;s Google email.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {user.staff.length === 0 ? (
              <p className="text-sm text-muted-foreground">Not on any campaign&apos;s staff.</p>
            ) : (
              <ul className="divide-y">
                {user.staff.map((s) => (
                  <li key={s.campaign_id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div className="space-y-1">
                      <p className="text-sm font-medium">{s.title}</p>
                      <div className="flex flex-wrap gap-1.5">
                        <StatusBadge tone={s.role === "campaign_admin" ? "brand" : "info"}>
                          {s.role === "campaign_admin" ? "Campaign admin" : "Moderator"}
                        </StatusBadge>
                        {s.permissions?.can_edit_voting && <StatusBadge tone="neutral">Can edit voting</StatusBadge>}
                      </div>
                    </div>
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/admin/campaigns/${s.campaign_id}/staff`}>Manage</Link>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Participation</CardTitle>
            <CardDescription>
              {user.participant ? (
                <>
                  Participant <span className="font-mono">{user.participant.participant_number}</span>
                </>
              ) : (
                "Hasn't registered as a participant. They can still vote."
              )}
            </CardDescription>
          </CardHeader>
          {user.participant && (
            <CardContent className="space-y-3">
              {user.participant.campaigns.length === 0 ? (
                <p className="text-sm text-muted-foreground">Not in a campaign yet.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {user.participant.campaigns.map((c) => (
                    <StatusBadge key={c.campaign_id} tone={PARTICIPATION_TONE[c.status]}>
                      {c.title}
                      {c.status !== "active" && ` · ${PARTICIPATION_LABEL[c.status]}`}
                    </StatusBadge>
                  ))}
                </div>
              )}
              <Button asChild variant="outline" size="sm">
                <Link href={`/admin/participants/${user.participant.id}`}>Open participant record</Link>
              </Button>
            </CardContent>
          )}
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between gap-4">
            <div className="space-y-1.5">
              <CardTitle>Recent activity</CardTitle>
              <CardDescription>Actions by or about this person.</CardDescription>
            </div>
            {activity.rows.length > 0 && (
              <Button asChild variant="ghost" size="sm">
                <Link href={`/admin/audit?user=${user.id}`}>View all</Link>
              </Button>
            )}
          </CardHeader>
          <CardContent>
            <AuditList
              rows={activity.rows}
              hasMore={false}
              basePath="/admin/audit"
              params={{ user: user.id }}
              emptyHint="Role changes, suspensions and other actions involving this person appear here."
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function UserPage({ params }: PageProps<"/admin/users/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton blocks={3} />}>
      <UserDetail params={params} />
    </Suspense>
  );
}
