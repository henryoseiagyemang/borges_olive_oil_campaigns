import Link from "next/link";
import type { Metadata } from "next";
import { ChevronLeft, Mail, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireStaff } from "@/lib/authz/session";
import { formatDate, formatDateTime } from "@/lib/format";
import { CampaignStatusBadge } from "@/modules/campaigns/components/badges";
import { ParticipantAvatar } from "@/modules/participants/components/participant-avatar";
import { ParticipationActions } from "@/modules/participants/components/participation-actions";
import { PARTICIPATION_LABEL, PARTICIPATION_TONE } from "@/modules/participants/components/participants-table";
import { getParticipantDetail } from "@/modules/participants/server/queries";
import { getCampaignPermissions } from "@/modules/campaigns/server/queries";
import { AccountStatusControl } from "@/modules/users/components/account-status-control";
import { ExtensionDialog } from "@/modules/submissions/components/extension-dialog";

export const metadata: Metadata = { title: "Participant" };

const ACTION_LABEL: Record<string, string> = {
  "participant.registered": "Became a participant",
  "participant.joined": "Joined campaign",
  "participant.withdrew": "Left campaign",
  "participant.disqualified": "Disqualified",
  "participant.reinstated": "Reinstated",
  "account.suspended": "Account suspended",
  "account.active": "Account reinstated",
};

export default async function ParticipantPage({ params }: PageProps<"/admin/participants/[id]">) {
  const { id } = await params;
  const user = await requireStaff();
  const { participant, profile, participations, events, weeks } = await getParticipantDetail(id);
  const perms = await Promise.all(participations.map((p) => getCampaignPermissions(p.campaign_id)));
  const campaignTitle = new Map(participations.map((p) => [p.campaign_id, p.campaigns?.title ?? "Campaign"]));

  return (
    <div className="space-y-8">
      <Link href="/admin/participants" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> All participants
      </Link>

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-center gap-5">
          <ParticipantAvatar name={profile.full_name} path={profile.avatar_path} className="size-20 text-lg" />
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-3xl font-semibold">{profile.full_name}</h1>
              {profile.account_status === "suspended" ? (
                <StatusBadge tone="danger">Suspended</StatusBadge>
              ) : (
                <StatusBadge tone="success">Active account</StatusBadge>
              )}
            </div>
            <p className="font-mono text-sm">{participant.participant_number}</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="size-4" /> {profile.email}
              </span>
              {profile.phone && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="size-4" /> {profile.phone}
                </span>
              )}
              <span>Participant since {formatDate(participant.registered_at)}</span>
            </div>
          </div>
        </div>
        {user.isSuperAdmin && (
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href={`/admin/users/${profile.id}`}>Roles & account</Link>
            </Button>
            {user.id !== profile.id && (
              <AccountStatusControl userId={profile.id} name={profile.full_name} status={profile.account_status} />
            )}
          </div>
        )}
      </div>

      {profile.account_status === "suspended" && profile.suspended_reason && (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
          Suspended {profile.suspended_at ? formatDateTime(profile.suspended_at) : ""}: {profile.suspended_reason}
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <Card>
          <CardHeader>
            <CardTitle>Campaigns</CardTitle>
            <CardDescription>Participation in the campaigns you can see.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {participations.map((p, i) => (
                <li key={p.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/admin/campaigns/${p.campaign_id}`} className="font-medium hover:underline">
                        {p.campaigns?.title}
                      </Link>
                      {p.campaigns && <CampaignStatusBadge status={p.campaigns.status} />}
                      <StatusBadge tone={PARTICIPATION_TONE[p.status]}>{PARTICIPATION_LABEL[p.status]}</StatusBadge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Joined {formatDate(p.joined_at)} · terms accepted {formatDateTime(p.accepted_terms_at)}
                    </p>
                    {p.status === "disqualified" && (
                      <p className="text-sm text-destructive">Reason: {p.disqualified_reason}</p>
                    )}
                  </div>
                  {perms[i].isAdmin && p.status !== "withdrawn" && (
                    <div className="flex flex-wrap gap-2">
                      {p.status === "active" && (
                        <ExtensionDialog
                          campaignParticipantId={p.id}
                          name={profile.full_name}
                          weeks={weeks.filter((w) => w.campaign_id === p.campaign_id)}
                        />
                      )}
                      <ParticipationActions
                        campaignParticipantId={p.id}
                        status={p.status}
                        name={profile.full_name}
                        campaignTitle={p.campaigns?.title ?? "this campaign"}
                      />
                    </div>
                  )}
                </li>
              ))}
              {participations.length === 0 && <li className="text-sm text-muted-foreground">Not in any campaign yet.</li>}
            </ul>
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>History</CardTitle>
          </CardHeader>
          <CardContent>
            {events.length === 0 ? (
              <p className="text-sm text-muted-foreground">No recorded activity yet.</p>
            ) : (
              <ol className="space-y-3">
                {events.map((e) => {
                  const reason = (e.diff as { reason?: string } | null)?.reason;
                  return (
                    <li key={e.id} className="text-sm">
                      <p className="font-medium">
                        {ACTION_LABEL[e.action] ?? e.action}
                        {e.campaign_id && campaignTitle.has(e.campaign_id) && (
                          <span className="font-normal text-muted-foreground"> · {campaignTitle.get(e.campaign_id)}</span>
                        )}
                      </p>
                      {reason && <p className="text-muted-foreground">“{reason}”</p>}
                      <p className="text-xs text-muted-foreground">{formatDateTime(e.created_at)}</p>
                    </li>
                  );
                })}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
