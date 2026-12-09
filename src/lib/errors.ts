import type { z } from "zod";

/** Uniform return type for Server Actions and services. */
export type ActionError = {
  code: string;
  message: string;
  fieldErrors?: Record<string, string[] | undefined>;
};
export type Result<T = void> = { ok: true; data: T } | { ok: false; error: ActionError };

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });
export const fail = (code: string, message: string, fieldErrors?: ActionError["fieldErrors"]): Result<never> => ({
  ok: false,
  error: { code, message, fieldErrors },
});

export function fromZod(error: z.ZodError): Result<never> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return fail("validation_error", "Please correct the highlighted fields.", fieldErrors);
}

/**
 * Maps Postgres / PostgREST errors to safe, user-facing messages.
 * Raw database messages are only surfaced for errors we raise deliberately
 * (P0001 business rules, 22023 invalid input, 42501 authorisation).
 */
/** Friendly messages for named CHECK constraints (the DB is the source of truth for these rules). */
const CONSTRAINT_MESSAGES: Record<string, string> = {
  campaigns_slug_check: "The URL slug can only use lowercase letters, numbers and hyphens.",
  campaigns_registration_chk: "Registration must close after it opens.",
  campaigns_registration_end_chk: "Registration must close before the campaign ends.",
  campaign_weeks_span_chk: "A week must end after it starts.",
  campaign_weeks_submission_chk: "The submission deadline must be after submissions open.",
  campaign_weeks_voting_chk: "Voting must close after it opens.",
  campaign_weeks_voting_after_chk: "Voting can't open before submissions open.",
  campaign_weeks_media_chk: "Allow at least one image or video per participant.",
  campaign_settings_media_chk: "Allow at least one image or video per participant.",
  campaign_settings_voting_rules_check: "Those voting rules aren't valid.",
};

export function fromDb(error: { code?: string; message: string } | null | undefined): Result<never> {
  if (!error) return fail("unknown", "Something went wrong. Please try again.");
  switch (error.code) {
    case "23514": {
      const name = Object.keys(CONSTRAINT_MESSAGES).find((key) => error.message.includes(key));
      return fail("rule_violation", name ? CONSTRAINT_MESSAGES[name] : "Some values aren't allowed. Please check the form.");
    }
    case "P0001":
    case "22023":
      return fail("rule_violation", error.message);
    case "42501":
      return fail("forbidden", "You don't have permission to do that.");
    case "23505":
      return fail("conflict", "That already exists.");
    case "P0002":
    case "PGRST116":
      return fail("not_found", "We couldn't find that record.");
    default:
      return fail("unknown", "Something went wrong. Please try again.");
  }
}
