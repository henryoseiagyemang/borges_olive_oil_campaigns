"use client";

import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { applyServerErrors, FormRootError, TextareaField, TextField } from "@/components/shared/form-fields";
import { TimezoneField } from "@/modules/campaigns/components/timezone-field";
import { settingsSchema, type SettingsForm as Values } from "../schemas";
import { savePlatformSettings } from "../server/actions";

export function SettingsForm({ initial }: { initial: Values }) {
  const form = useForm<Values>({ resolver: zodResolver(settingsSchema), defaultValues: initial });
  const banner = useWatch({ control: form.control, name: "maintenance_banner" }) ?? "";

  const onSubmit = form.handleSubmit(async (values) => {
    const result = await savePlatformSettings(values);
    if (!result.ok) return applyServerErrors(form, result);
    toast.success("Settings saved");
    form.reset(values);
  });

  const errors = form.formState.errors;
  return (
    <form onSubmit={onSubmit} noValidate className="max-w-xl">
      <FieldGroup>
        <FormRootError message={errors.root?.message ?? errors.default_timezone?.message} />
        <TextField
          form={form}
          name="support_email"
          label="Support email"
          type="email"
          description="Shown in the site footer so participants know who to contact."
        />
        <TimezoneField
          form={form}
          name="default_timezone"
          label="Default time zone"
          description="Pre-selected when you create a new campaign. Each campaign can still use its own zone."
        />
        <TextareaField
          form={form}
          name="maintenance_banner"
          label="Site banner"
          rows={2}
          maxLength={200}
          description={`Optional notice shown at the top of every public and portal page, e.g. planned downtime. Leave empty to hide it. ${banner.trim().length}/200`}
        />
        <div className="flex gap-2">
          <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isDirty}>
            {form.formState.isSubmitting && <Spinner />}
            Save settings
          </Button>
          {form.formState.isDirty && (
            <Button type="button" variant="ghost" onClick={() => form.reset()}>
              Discard changes
            </Button>
          )}
        </div>
      </FieldGroup>
    </form>
  );
}
