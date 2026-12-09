"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel, FieldDescription } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { Spinner } from "@/components/ui/spinner";
import { updateProfile } from "../actions";
import { profileSchema, type ProfileInput } from "../schemas";
import { applyServerErrors, FormRootError, TextField } from "@/components/shared/form-fields";

export function ProfileForm({ defaults }: { defaults: { fullName: string; phone: string | null; bio: string | null } }) {
  const form = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: defaults.fullName, phone: defaults.phone ?? "", bio: defaults.bio ?? "" },
  });
  const bioError = form.formState.errors.bio;

  const onSubmit = form.handleSubmit(async (values) => {
    const result = await updateProfile(values);
    if (!result.ok) return applyServerErrors(form, result);
    toast.success("Profile saved");
    form.reset(values);
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        <FormRootError message={form.formState.errors.root?.message} />
        <TextField form={form} name="fullName" label="Full name" autoComplete="name" />
        <TextField form={form} name="phone" label="Phone number" type="tel" autoComplete="tel" placeholder="+44 20 7946 0958" />
        <Field data-invalid={Boolean(bioError)}>
          <FieldLabel htmlFor="field-bio">Short biography</FieldLabel>
          <Textarea id="field-bio" rows={4} aria-invalid={Boolean(bioError)} {...form.register("bio")} />
          {!bioError && <FieldDescription>Shown on your public participant profile. Up to 500 characters.</FieldDescription>}
          <FieldError errors={bioError ? [{ message: bioError.message }] : undefined} />
        </Field>
        <div>
          <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isDirty}>
            {form.formState.isSubmitting && <Spinner />}
            Save changes
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}
