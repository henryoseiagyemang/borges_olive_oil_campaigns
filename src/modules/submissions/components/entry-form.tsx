"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { applyServerErrors, FormRootError, TextareaField, TextField } from "@/components/shared/form-fields";
import { startEntry, updateEntry } from "../actions";

const schema = z.object({
  title: z.string().trim().min(2, "Give your entry a title").max(120),
  caption: z.string().trim().max(1000, "Keep the caption under 1000 characters"),
});
type Values = z.infer<typeof schema>;

/** Title + caption. Creates the draft (when `weekId` is given) or updates an existing entry. */
export function EntryForm({
  weekId,
  submissionId,
  defaults,
  disabled,
}: {
  weekId?: string;
  submissionId?: string;
  defaults?: Partial<Values>;
  disabled?: boolean;
}) {
  const router = useRouter();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { title: defaults?.title ?? "", caption: defaults?.caption ?? "" },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    if (submissionId) {
      const result = await updateEntry(submissionId, values);
      if (!result.ok) return applyServerErrors(form, result);
      toast.success("Saved");
      form.reset(values);
      return;
    }
    if (!weekId) return;
    const result = await startEntry(weekId, values);
    if (!result.ok) return applyServerErrors(form, result);
    router.push(`/portal/submissions/${result.data.id}`);
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      <fieldset disabled={disabled} className="contents">
        <FieldGroup>
          <FormRootError message={form.formState.errors.root?.message} />
          <TextField form={form} name="title" label="Entry title" placeholder="Sunday breakfast with the family" />
          <TextareaField form={form} name="caption" label="Caption (optional)" rows={3} description="Tell voters the story behind it." />
          {!disabled && (
            <div>
              <Button type="submit" disabled={form.formState.isSubmitting || (Boolean(submissionId) && !form.formState.isDirty)}>
                {form.formState.isSubmitting && <Spinner />}
                {submissionId ? "Save details" : "Continue to upload"}
              </Button>
            </div>
          )}
        </FieldGroup>
      </fieldset>
    </form>
  );
}
