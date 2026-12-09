import { StatusBadge } from "@/components/shared/status-badge";
import { CAMPAIGN_STATUS, WEEK_STATUS, type CampaignStatus, type WeekStatus } from "../lib";

export function CampaignStatusBadge({ status }: { status: CampaignStatus }) {
  const meta = CAMPAIGN_STATUS[status];
  return <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>;
}

export function WeekStatusBadge({ status }: { status: WeekStatus }) {
  const meta = WEEK_STATUS[status];
  return <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>;
}
