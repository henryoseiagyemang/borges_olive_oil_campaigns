"use client";

import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { applyServerErrors, FormRootError, TextareaField, TextField } from "@/components/shared/form-fields";
import { isoToLocalInput, localInputToIso } from "@/lib/datetime";
import { createCampaign } from "../actions";
import { slugify } from "../lib";
import { createCampaignFormSchema, type CreateCampaignForm as Values } from "../schemas";
import { TimezoneField } from "./timezone-field";

function nextMonday9am(weeksAhead = 2) {
  const d = new Date();
  d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7) + 7 * (weeksAhead - 1));
  d.setHours(9, 0, 0, 0);
  return d;
}

export function CreateCampaignForm({ defaultTimezone }: { defaultTimezone?: string }) {
  const router = useRouter();
  const start = nextMonday9am();
  const form = useForm<Values>({
    resolver: zodResolver(createCampaignFormSchema),
    defaultValues: {
      title: "",
      slug: "",
      topic: "",
      description: "",
      objective: "",
      terms: "",
      timezone: defaultTimezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      startDate: isoToLocalInput(start.toISOString()),
      durationWeeks: 4,
      registrationOpensAt: isoToLocalInput(new Date(start.getTime() - 7 * 86_400_000).toISOString()),
      registrationClosesAt: isoToLocalInput(new Date(start.getTime() + 7 * 86_400_000).toISOString()),
      adminEmail: "",
    },
  });
  const weeks = Number(useWatch({ control: form.control, name: "durationWeeks" })) || 0;

  const onSubmit = form.handleSubmit(async (v) => {
    const result = await createCampaign({
      ...v,
      startDate: localInputToIso(v.startDate),
      registrationOpensAt: localInputToIso(v.registrationOpensAt),
      registrationClosesAt: localInputToIso(v.registrationClosesAt),
    });
    if (!result.ok) return applyServerErrors(form, result);
    if (result.data.warning) toast.warning(result.data.warning);
    else toast.success("Campaign created as a draft");
    router.push(`/admin/campaigns/${result.data.id}/weeks`);
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <FormRootError message={form.formState.errors.root?.message} />
        <Card>
          <CardHeader>
            <CardTitle>About the campaign</CardTitle>
            <CardDescription>What participants and voters will read on the campaign page.</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <TextField
                form={form}
                name="title"
                label="Title"
                placeholder="Mediterranean Moments"
                onBlur={(e) => {
                  if (!form.getValues("slug")) form.setValue("slug", slugify(e.target.value), { shouldValidate: true });
                }}
              />
              <TextField
                form={form}
                name="slug"
                label="URL slug"
                description="Used in the address: /campaigns/your-slug. Can be changed while it's a draft."
              />
              <TextField form={form} name="topic" label="Topic" placeholder="Everyday moments with olive oil" />
              <TextareaField form={form} name="description" label="Description" rows={4} />
              <TextareaField form={form} name="objective" label="Objective (optional)" rows={2} />
              <TextareaField
                form={form}
                name="terms"
                label="Terms and conditions"
                rows={6}
                description="Participants must accept these to join."
              />
            </FieldGroup>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Schedule</CardTitle>
            <CardDescription>Weeks are generated automatically; you can edit each one afterwards.</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <TextField form={form} name="startDate" label="Week 1 starts" type="datetime-local" />
              <TextField
                form={form}
                name="durationWeeks"
                label="Number of weeks"
                type="number"
                min={1}
                max={52}
                description={weeks > 0 ? `${weeks} weekly theme${weeks === 1 ? "" : "s"} will be created.` : undefined}
              />
              <TextField form={form} name="registrationOpensAt" label="Registration opens" type="datetime-local" />
              <TextField form={form} name="registrationClosesAt" label="Registration closes" type="datetime-local" />
              <TimezoneField form={form} name="timezone" />
            </FieldGroup>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Campaign administrator</CardTitle>
            <CardDescription>Optional. They must have signed in once with Google.</CardDescription>
          </CardHeader>
          <CardContent>
            <TextField form={form} name="adminEmail" label="Email" type="email" placeholder="name@gmail.com" />
          </CardContent>
        </Card>
        <Button type="submit" size="lg" className="w-full" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Spinner />}
          Create draft campaign
        </Button>
      </div>
    </form>
  );
}
