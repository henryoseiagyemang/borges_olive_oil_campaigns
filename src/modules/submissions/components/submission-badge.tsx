import { StatusBadge } from "@/components/shared/status-badge";
import { SUBMISSION_STATUS, type SubmissionStatus } from "../lib";

export function SubmissionBadge({ status }: { status: SubmissionStatus }) {
  const meta = SUBMISSION_STATUS[status];
  return <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>;
}
