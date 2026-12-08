"use client";

import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import type { Result } from "@/lib/errors";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

/** Applies server-side field errors from a Result onto a react-hook-form instance. */
export function applyServerErrors<T extends FieldValues>(form: UseFormReturn<T>, result: Result<unknown>) {
  if (result.ok) return;
  const fieldErrors = result.error.fieldErrors ?? {};
  let applied = false;
  for (const [key, messages] of Object.entries(fieldErrors)) {
    if (key === "_form" || !messages?.length) continue;
    form.setError(key as Path<T>, { type: "server", message: messages[0] });
    applied = true;
  }
  if (!applied) form.setError("root", { type: "server", message: result.error.message });
}

export function TextField<T extends FieldValues>({
  form,
  name,
  label,
  description,
  ...inputProps
}: {
  form: UseFormReturn<T>;
  name: Path<T>;
  label: string;
  description?: string;
} & Omit<React.ComponentProps<typeof Input>, "name" | "form">) {
  const error = form.formState.errors[name];
  const id = `field-${name}`;
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} aria-invalid={Boolean(error)} {...inputProps} {...form.register(name)} />
      {description && !error && <FieldDescription>{description}</FieldDescription>}
      <FieldError errors={error ? [{ message: String(error.message) }] : undefined} />
    </Field>
  );
}

export function FormRootError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
      {message}
    </div>
  );
}
