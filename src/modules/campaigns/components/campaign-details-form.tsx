"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { applyServerErrors, FormRootError, TextareaField, TextField } from "@/components/shared/form-fields";
import { isoToLocalInput, localInputToIso } from "@/lib/datetime";
import type { Tables } from "@/types/database";
import { updateCampaignDetails } from "../actions";
import { campaignDetailsFormSchema, type CampaignDetailsForm as Values } from "../schemas";
import { TimezoneField } from "./timezone-field";

export function CampaignDetailsForm({ campaign, canEdit }: { campaign: Tables<"campaigns">; canEdit: boolean }) {
  const form = useForm<Values>({
    resolver: zodResolver(campaignDetailsFormSchema),
    defaultValues: {
      title: campaign.title,
      slug: campaign.slug,
      topic: campaign.topic,
      description: campaign.description,
      objective: campaign.objective ?? "",
      terms: campaign.terms,
      timezone: campaign.timezone,
      registrationOpensAt: isoToLocalInput(campaign.registration_opens_at),
      registrationClosesAt: isoToLocalInput(campaign.registration_closes_at),
    },
  });
  const isDraft = campaign.status === "draft";

  const onSubmit = form.handleSubmit(async (v) => {
    const result = await updateCampaignDetails(campaign.id, {
      ...v,
      registrationOpensAt: localInputToIso(v.registrationOpensAt),
      registrationClosesAt: localInputToIso(v.registrationClosesAt),
    });
    if (!result.ok) return applyServerErrors(form, result);
    toast.success("Campaign details saved");
    form.reset(v);
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      <fieldset disabled={!canEdit} className="contents">
        <FieldGroup>
          <FormRootError message={form.formState.errors.root?.message} />
          <div className="grid gap-6 md:grid-cols-2">
            <TextField form={form} name="title" label="Title" />
            <TextField
              form={form}
              name="slug"
              label="URL slug"
              readOnly={!isDraft}
              description={isDraft ? "/campaigns/your-slug" : "Locked once the campaign is published."}
            />
          </div>
          <TextField form={form} name="topic" label="Topic" />
          <TextareaField form={form} name="description" label="Description" rows={4} />
          <TextareaField form={form} name="objective" label="Objective" rows={2} />
          <div className="grid gap-6 md:grid-cols-2">
            <TextField form={form} name="registrationOpensAt" label="Registration opens" type="datetime-local" />
            <TextField form={form} name="registrationClosesAt" label="Registration closes" type="datetime-local" />
          </div>
          <TimezoneField form={form} name="timezone" />
          <TextareaField form={form} name="terms" label="Terms and conditions" rows={8} />
          {canEdit && (
            <div>
              <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isDirty}>
                {form.formState.isSubmitting && <Spinner />}
                Save details
              </Button>
            </div>
          )}
        </FieldGroup>
      </fieldset>
    </form>
  );
}
