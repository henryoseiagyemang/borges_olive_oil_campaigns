"use client";

import { Lock } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import {
  applyServerErrors,
  CheckboxGroupField,
  FormRootError,
  SelectField,
  SwitchField,
  TextField,
} from "@/components/shared/form-fields";
import type { Tables } from "@/types/database";
import { updateSettings } from "../actions";
import { settingsSchema, type SettingsForm as Values } from "../schemas";

type Rules = { strategy?: Values["strategy"]; daily_cap?: number; rate_limit_per_minute?: number };

export function SettingsForm({
  settings,
  canEditVoting,
  canEditMedia,
  isSuperAdmin,
}: {
  settings: Tables<"campaign_settings">;
  canEditVoting: boolean;
  canEditMedia: boolean;
  isSuperAdmin: boolean;
}) {
  const rules = (settings.voting_rules ?? {}) as Rules;
  const form = useForm<Values>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      strategy: rules.strategy ?? "per_participant_per_week",
      dailyCap: rules.daily_cap ?? 10,
      rateLimitPerMinute: rules.rate_limit_per_minute ?? 20,
      publicVoteTotals: settings.public_vote_totals,
      participantsCanVote: settings.participants_can_vote,
      ipVotesPerParticipantWeek: settings.ip_votes_per_participant_week,
      ipVotesPerHour: settings.ip_votes_per_hour,
      defaultAllowedMedia: settings.default_allowed_media,
      defaultMaxImages: settings.default_max_images,
      defaultMaxVideos: settings.default_max_videos,
      defaultMaxFileSizeMb: settings.default_max_file_size_mb,
    },
  });
  const strategy = useWatch({ control: form.control, name: "strategy" });
  const locked = Boolean(settings.rules_locked_at) && !isSuperAdmin;
  const votingDisabled = !canEditVoting || locked;

  const onSubmit = form.handleSubmit(async (v) => {
    const result = await updateSettings(settings.campaign_id, v);
    if (!result.ok) return applyServerErrors(form, result);
    toast.success("Settings saved");
    form.reset(v);
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <FormRootError message={form.formState.errors.root?.message} />

      <Card>
        <CardHeader>
          <CardTitle>Voting rules</CardTitle>
          <CardDescription>
            Voters don&apos;t sign up: each device gets a vote, protected by Cloudflare Turnstile and the IP limits below.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {settings.rules_locked_at && (
            <p className="mb-6 flex items-start gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">
              <Lock className="mt-0.5 size-4 shrink-0" />
              {isSuperAdmin
                ? "Voting has started. As a super administrator you can still change these settings; changes are recorded in the audit log."
                : "Voting has started, so these settings are locked. Ask a super administrator if they must change."}
            </p>
          )}
          <fieldset disabled={votingDisabled} className="contents">
            <FieldGroup>
              <SelectField
                form={form}
                name="strategy"
                label="How many votes can a voter cast?"
                options={[
                  { value: "per_participant_per_week", label: "One vote per participant each week (recommended)" },
                  { value: "once_per_week", label: "One vote per week in total" },
                  { value: "multiple", label: "Several votes per participant, up to a daily limit" },
                ]}
              />
              {strategy === "multiple" && (
                <TextField form={form} name="dailyCap" label="Daily vote limit per voter" type="number" min={1} max={1000} />
              )}
              <div className="grid gap-4 sm:grid-cols-3">
                <TextField
                  form={form}
                  name="ipVotesPerParticipantWeek"
                  label="Votes per IP, per participant, per week"
                  type="number"
                  min={1}
                  description="Allows for households and shared Wi-Fi."
                />
                <TextField form={form} name="ipVotesPerHour" label="Votes per IP per hour" type="number" min={1} />
                <TextField form={form} name="rateLimitPerMinute" label="Votes per device per minute" type="number" min={1} />
              </div>
              <SwitchField
                form={form}
                name="publicVoteTotals"
                label="Show vote totals publicly"
                description="Hiding totals during voting discourages vote farming. Leaderboard positions still show."
              />
              <SwitchField
                form={form}
                name="participantsCanVote"
                label="Signed-in participants can vote"
                description="They can never vote for their own entry."
              />
            </FieldGroup>
          </fieldset>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Default media rules</CardTitle>
          <CardDescription>Used for new weeks. Existing weeks keep their own rules (edit them on the Weeks tab).</CardDescription>
        </CardHeader>
        <CardContent>
          <fieldset disabled={!canEditMedia} className="contents">
            <FieldGroup>
              <CheckboxGroupField
                form={form}
                name="defaultAllowedMedia"
                label="Allowed media"
                options={[
                  { value: "image", label: "Photos" },
                  { value: "video", label: "Videos" },
                ]}
              />
              <div className="grid gap-4 sm:grid-cols-3">
                <TextField form={form} name="defaultMaxImages" label="Max photos" type="number" min={0} max={50} />
                <TextField form={form} name="defaultMaxVideos" label="Max videos" type="number" min={0} max={20} />
                <TextField
                  form={form}
                  name="defaultMaxFileSizeMb"
                  label="Max file size (MB)"
                  type="number"
                  min={1}
                  max={2048}
                  description="The Supabase Free plan caps uploads at 50 MB."
                />
              </div>
            </FieldGroup>
          </fieldset>
        </CardContent>
      </Card>

      {(canEditVoting || canEditMedia) && (
        <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isDirty}>
          {form.formState.isSubmitting && <Spinner />}
          Save settings
        </Button>
      )}
    </form>
  );
}
