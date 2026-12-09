/** Friendly messages for cast_vote reason codes (shared by the API route and UI). */
export const VOTE_MESSAGES: Record<string, string> = {
  ok: "Thanks for voting!",
  duplicate: "You've already voted for this entry this week.",
  already_voted_this_week: "You've already used your vote for this week.",
  daily_cap: "You've reached today's vote limit. Come back tomorrow!",
  rate_limited: "You're voting very fast. Please wait a moment and try again.",
  ip_cap: "This connection has reached its vote limit for this entry this week.",
  voting_closed: "Voting for this week is closed.",
  campaign_not_active: "Voting is paused right now.",
  submission_not_eligible: "This entry can't receive votes.",
  self_vote: "You can't vote for your own entry.",
  participants_cannot_vote: "Participants can't vote in this campaign.",
  voter_suspended: "Your account can't vote.",
  invalid_device: "We couldn't recognise your browser. Please refresh and try again.",
  captcha_failed: "We couldn't confirm you're human. Please try again.",
  bad_request: "Something went wrong. Please refresh and try again.",
};

export const voteMessage = (code: string) => VOTE_MESSAGES[code] ?? VOTE_MESSAGES.bad_request;

export type VoteResponse = { ok: boolean; code: string; message: string; votes: number | null };
export type VoterState = { voted: string[]; counts: Record<string, number | null> };
