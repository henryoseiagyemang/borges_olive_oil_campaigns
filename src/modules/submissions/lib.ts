import type { Enums } from "@/types/database";
import type { Tone } from "@/components/shared/status-badge";

export type SubmissionStatus = Enums<"submission_status">;

export const SUBMISSION_STATUS: Record<SubmissionStatus, { label: string; tone: Tone; help: string }> = {
  draft: { label: "Draft", tone: "neutral", help: "Not submitted yet. Add your files and submit before the deadline." },
  pending_review: { label: "In review", tone: "info", help: "The campaign team is reviewing your entry." },
  approved: { label: "Approved", tone: "success", help: "Your entry is live in the gallery and can receive votes." },
  rejected: { label: "Needs changes", tone: "danger", help: "See the feedback, update your entry and resubmit while the week is open." },
  flagged: { label: "On hold", tone: "warning", help: "Your entry is temporarily hidden while the team takes another look." },
  withdrawn: { label: "Withdrawn", tone: "neutral", help: "You withdrew this entry." },
};

export const editableStatuses: SubmissionStatus[] = ["draft", "rejected"];

export type MediaItem = {
  id: string;
  kind: "image" | "video";
  storage_path: string;
  thumbnail_path: string | null;
  mime_type: string;
  size_bytes: number;
  duration_seconds: number | null;
  width: number | null;
  height: number | null;
};

export type SignedMedia = MediaItem & { url: string | null; thumbUrl: string | null };

export const formatBytes = (n: number) =>
  n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
