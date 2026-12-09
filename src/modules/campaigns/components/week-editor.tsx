"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import {
  applyServerErrors,
  CheckboxGroupField,
  FormRootError,
  TextareaField,
  TextField,
} from "@/components/shared/form-fields";
import { isoToLocalInput, localInputToIso } from "@/lib/datetime";
import type { Tables } from "@/types/database";
import { setWeekImage, updateWeek } from "../actions";
import { weekFormSchema, type WeekForm } from "../schemas";
import { AssetUploader } from "./asset-uploader";

const DATE_FIELDS = [
  "weekStart",
  "weekEnd",
  "submissionOpensAt",
  "submissionDeadline",
  "votingOpensAt",
  "votingClosesAt",
] as const;

export function WeekEditor({
  week,
  locked,
  onSaved,
}: {
  week: Tables<"campaign_weeks">;
  /** Dates are frozen once the week has closed. */
  locked: boolean;
  onSaved: () => void;
}) {
  const form = useForm<WeekForm>({
    resolver: zodResolver(weekFormSchema),
    defaultValues: {
      themeTitle: week.theme_title,
      themeDescription: week.theme_description ?? "",
      themeInstructions: week.theme_instructions ?? "",
      weekStart: isoToLocalInput(week.week_start),
      weekEnd: isoToLocalInput(week.week_end),
      submissionOpensAt: isoToLocalInput(week.submission_opens_at),
      submissionDeadline: isoToLocalInput(week.submission_deadline),
      votingOpensAt: isoToLocalInput(week.voting_opens_at),
      votingClosesAt: isoToLocalInput(week.voting_closes_at),
      allowedMedia: week.allowed_media,
      maxImages: week.max_images,
      maxVideos: week.max_videos,
      maxFileSizeMb: week.max_file_size_mb,
      maxVideoSeconds: week.max_video_seconds,
    },
  });

  const onSubmit = form.handleSubmit(async (v) => {
    const payload = { ...v } as Record<string, unknown>;
    for (const key of DATE_FIELDS) payload[key] = localInputToIso(v[key]);
    const result = await updateWeek(week.campaign_id, week.id, payload);
    if (!result.ok) return applyServerErrors(form, result);
    toast.success(`Week ${week.week_number} saved`);
    onSaved();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-8">
      <FormRootError message={form.formState.errors.root?.message} />
      <FieldGroup>
        <TextField form={form} name="themeTitle" label="Theme title" />
        <TextareaField form={form} name="themeDescription" label="Short description" rows={2} />
        <TextareaField
          form={form}
          name="themeInstructions"
          label="Instructions for participants"
          rows={5}
          description="Shown in the submission wizard."
        />
      </FieldGroup>

      <AssetUploader
        campaignId={week.campaign_id}
        folder="weeks"
        currentPath={week.theme_image_path}
        label="Theme image"
        hint="Optional. Landscape works best; JPG, PNG or WebP up to 10 MB. Saved immediately."
        aspect="aspect-[16/9]"
        onSave={(path) => setWeekImage(week.campaign_id, week.id, path)}
      />

      <FieldSet disabled={locked}>
        <FieldLegend>Schedule (your local time)</FieldLegend>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField form={form} name="weekStart" label="Week starts" type="datetime-local" />
          <TextField form={form} name="weekEnd" label="Week ends" type="datetime-local" />
          <TextField form={form} name="submissionOpensAt" label="Submissions open" type="datetime-local" />
          <TextField form={form} name="submissionDeadline" label="Submission deadline" type="datetime-local" />
          <TextField form={form} name="votingOpensAt" label="Voting opens" type="datetime-local" />
          <TextField form={form} name="votingClosesAt" label="Voting closes" type="datetime-local" />
        </div>
      </FieldSet>

      <FieldSet>
        <FieldLegend>Media rules</FieldLegend>
        <FieldGroup>
          <CheckboxGroupField
            form={form}
            name="allowedMedia"
            label="Allowed media"
            options={[
              { value: "image", label: "Photos" },
              { value: "video", label: "Videos" },
            ]}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField form={form} name="maxImages" label="Max photos" type="number" min={0} max={50} />
            <TextField form={form} name="maxVideos" label="Max videos" type="number" min={0} max={20} />
            <TextField
              form={form}
              name="maxFileSizeMb"
              label="Max file size (MB)"
              type="number"
              min={1}
              max={50}
              description="50 MB is the storage limit; large videos are shrunk on the participant's device."
            />
            <TextField
              form={form}
              name="maxVideoSeconds"
              label="Max video length (seconds)"
              type="number"
              min={5}
              max={600}
              description="Default 90 seconds keeps compressed videos sharp."
            />
          </div>
        </FieldGroup>
      </FieldSet>

      <Button type="submit" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting && <Spinner />}
        Save week
      </Button>
    </form>
  );
}
