/** Report catalogue (shared by the Reports page and the download route). */
export const REPORTS = {
  participants: {
    label: "Participants",
    description: "Everyone in the campaign: number, name, email, phone, status, entries and votes received.",
  },
  submissions: {
    label: "Submissions",
    description: "Every submitted entry by week: status, review feedback, dates, files and votes.",
  },
  "weekly-votes": {
    label: "Weekly votes",
    description: "Each week's ranking with vote counts (same tie rule as the leaderboard).",
  },
  leaderboard: {
    label: "Overall leaderboard",
    description: "Final or current overall ranking with total votes and a weekly breakdown.",
  },
  summary: {
    label: "Campaign summary",
    description: "Key figures, engagement and a week-by-week breakdown.",
  },
} as const;

export type ReportKey = keyof typeof REPORTS;
export const REPORT_KEYS = Object.keys(REPORTS) as ReportKey[];
