/** Turns audit_logs rows into readable sentences (pure: unit-tested). */

export type AuditEntry = {
  action: string;
  campaign_title: string | null;
  subject_name: string | null;
  diff: unknown;
};

const STAFF_ROLE: Record<string, string> = { campaign_admin: "campaign admin", moderator: "moderator" };
const SETTING_LABEL: Record<string, string> = {
  support_email: "support email",
  default_timezone: "default time zone",
  maintenance_banner: "site banner",
  notification_channels: "notification channels",
};
const CAMPAIGN_ACTION: Record<string, string> = {
  created: "Created the campaign",
  updated: "Edited campaign details",
  rescheduled: "Rescheduled the campaign",
  deleted: "Deleted the campaign",
  publish: "Published the campaign",
  pause: "Paused the campaign",
  resume: "Resumed the campaign",
  complete: "Completed the campaign",
  archive: "Archived the campaign",
  cancel: "Cancelled the campaign",
};
const WEEK_ACTION: Record<string, string> = {
  added: "Added a week",
  updated: "Edited a week's theme or schedule",
  deleted: "Deleted week",
  publish: "Published a week",
  unpublish: "Unpublished a week",
  close_submissions: "Closed submissions for a week",
  open_voting: "Opened voting for a week",
  close_voting: "Closed voting for a week",
};
const PARTICIPANT_ACTION: Record<string, string> = {
  registered: "became a participant",
  joined: "joined the campaign",
  withdrew: "left the campaign",
  disqualified: "was disqualified",
  reinstated: "was reinstated",
};
const REPORT_LABEL: Record<string, string> = {
  participants: "participants",
  submissions: "submissions",
  "weekly-votes": "weekly votes",
  leaderboard: "overall leaderboard",
  summary: "campaign summary",
};

const str = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : null);
const show = (v: unknown) => {
  if (v === null || v === undefined || v === "") return "nothing";
  return `“${typeof v === "string" ? v : JSON.stringify(v)}”`;
};

function staffRole(diff: Record<string, unknown>) {
  const role = STAFF_ROLE[str(diff.role) ?? ""] ?? "staff";
  const perms = diff.permissions as { can_edit_voting?: boolean } | undefined;
  return role === "moderator" && perms?.can_edit_voting ? "moderator who can edit voting" : role;
}

/** A one-line description plus an optional detail (reasons, values). */
export function describeAudit(entry: AuditEntry): { text: string; detail?: string } {
  const [category, verb = ""] = entry.action.split(".");
  const diff = (entry.diff && typeof entry.diff === "object" ? entry.diff : {}) as Record<string, unknown>;
  const who = entry.subject_name ?? "a user";
  const reason = str(diff.reason) ?? undefined;

  switch (category) {
    case "account":
      return verb === "suspended"
        ? { text: `Suspended ${who}'s account`, detail: reason }
        : { text: `Reinstated ${who}'s account` };
    case "role":
      return { text: verb === "granted" ? `Made ${who} a super admin` : `Removed ${who}'s super admin role` };
    case "staff":
      if (verb === "assigned") return { text: `Added ${who} as ${staffRole(diff)}` };
      if (verb === "updated") return { text: `Changed ${who}'s role to ${staffRole(diff)}` };
      return { text: `Removed ${who} from the campaign staff` };
    case "setting": {
      const key = str(diff.key) ?? "";
      return { text: `Changed the ${SETTING_LABEL[key] ?? key}`, detail: `${show(diff.from)} → ${show(diff.to)}` };
    }
    case "settings":
      return {
        text: verb === "updated_after_lock" ? "Changed voting settings after voting started" : "Changed campaign settings",
      };
    case "campaign": {
      const base = CAMPAIGN_ACTION[verb] ?? `Campaign ${verb.replaceAll("_", " ")}`;
      if (verb === "created") return { text: `${base} “${str(diff.title) ?? ""}”`, detail: diff.weeks ? `${str(diff.weeks)} weeks` : undefined };
      return { text: base, detail: reason };
    }
    case "week": {
      const base = WEEK_ACTION[verb] ?? `Week ${verb.replaceAll("_", " ")}`;
      return { text: verb === "deleted" && diff.week_number ? `${base} ${str(diff.week_number)}` : base };
    }
    case "weeks":
      return { text: "Reordered the weeks" };
    case "participant":
      return { text: `${who} ${PARTICIPANT_ACTION[verb] ?? verb.replaceAll("_", " ")}`, detail: reason };
    case "submission":
      return verb === "exception_granted"
        ? { text: `Gave ${who} a late-submission extension`, detail: reason }
        : { text: `Submission ${verb.replaceAll("_", " ")}` };
    case "media":
      return {
        text: "Requested a media ZIP export",
        detail: typeof diff.files === "number" ? `${diff.files} file${diff.files === 1 ? "" : "s"}` : undefined,
      };
    case "report": {
      const format = str(diff.format)?.toUpperCase();
      return {
        text: `Downloaded the ${REPORT_LABEL[str(diff.report) ?? ""] ?? "campaign"} report${format ? ` (${format === "XLSX" ? "Excel" : format})` : ""}`,
        detail: typeof diff.rows === "number" ? `${diff.rows} rows` : undefined,
      };
    }
    case "tallies":
      return { text: "Reconciled vote tallies", detail: typeof diff.rows === "number" ? `${diff.rows} corrected` : undefined };
    default:
      return { text: entry.action };
  }
}
