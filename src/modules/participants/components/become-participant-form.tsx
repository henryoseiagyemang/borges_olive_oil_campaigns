"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { celebrate } from "@/components/motion/celebration";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { applyServerErrors, FormRootError, TextareaField, TextField } from "@/components/shared/form-fields";
import { safeNext } from "@/lib/format";
import { becomeParticipant } from "../actions";
import { becomeParticipantSchema, type BecomeParticipantInput } from "../schemas";

export function BecomeParticipantForm({
  defaults,
  next,
}: {
  defaults: { fullName: string; phone: string | null; bio: string | null };
  next?: string;
}) {
  const router = useRouter();
  const form = useForm<BecomeParticipantInput>({
    resolver: zodResolver(becomeParticipantSchema),
    defaultValues: { fullName: defaults.fullName, phone: defaults.phone ?? "", bio: defaults.bio ?? "" },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    const result = await becomeParticipant(values);
    if (!result.ok) return applyServerErrors(form, result);
    toast.success(`Welcome! Your participant number is ${result.data.participantNumber}`);
    celebrate();
    router.push(safeNext(next, "/portal/campaigns"));
    router.refresh();
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        <FormRootError message={form.formState.errors.root?.message} />
        <TextField
          form={form}
          name="fullName"
          label="Full name"
          autoComplete="name"
          description="Shown on your entries and the leaderboards."
        />
        <TextField
          form={form}
          name="phone"
          label="Phone number"
          type="tel"
          autoComplete="tel"
          placeholder="+44 20 7946 0958"
          description="Only campaign staff see this. We use it to contact winners."
        />
        <TextareaField
          form={form}
          name="bio"
          label="Short biography (optional)"
          rows={3}
          description="A line or two for your public participant profile."
        />
        <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Spinner />}
          Get my participant number
        </Button>
      </FieldGroup>
    </form>
  );
}
