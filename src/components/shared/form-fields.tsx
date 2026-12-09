"use client";

import { Controller, type FieldValues, type Path, type UseFormReturn } from "react-hook-form";
import type { Result } from "@/lib/errors";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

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

function errorOf<T extends FieldValues>(form: UseFormReturn<T>, name: Path<T>) {
  const parts = name.split(".");
  let node: unknown = form.formState.errors;
  for (const p of parts) node = (node as Record<string, unknown> | undefined)?.[p];
  const message = (node as { message?: string } | undefined)?.message;
  return message ? [{ message }] : undefined;
}

type Base<T extends FieldValues> = { form: UseFormReturn<T>; name: Path<T>; label: string; description?: string };

export function TextField<T extends FieldValues>({
  form,
  name,
  label,
  description,
  ...inputProps
}: Base<T> & Omit<React.ComponentProps<typeof Input>, "name" | "form">) {
  const errors = errorOf(form, name);
  const id = `field-${name}`;
  const { onBlur, onChange, ...rest } = inputProps;
  const registered = form.register(name);
  return (
    <Field data-invalid={Boolean(errors)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        aria-invalid={Boolean(errors)}
        {...rest}
        {...registered}
        onBlur={(e) => {
          void registered.onBlur(e);
          onBlur?.(e);
        }}
        onChange={(e) => {
          void registered.onChange(e);
          onChange?.(e);
        }}
      />
      {description && !errors && <FieldDescription>{description}</FieldDescription>}
      <FieldError errors={errors} />
    </Field>
  );
}

export function TextareaField<T extends FieldValues>({
  form,
  name,
  label,
  description,
  ...props
}: Base<T> & Omit<React.ComponentProps<typeof Textarea>, "name" | "form">) {
  const errors = errorOf(form, name);
  const id = `field-${name}`;
  return (
    <Field data-invalid={Boolean(errors)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Textarea id={id} aria-invalid={Boolean(errors)} {...props} {...form.register(name)} />
      {description && !errors && <FieldDescription>{description}</FieldDescription>}
      <FieldError errors={errors} />
    </Field>
  );
}

export function SwitchField<T extends FieldValues>({ form, name, label, description }: Base<T>) {
  const id = `field-${name}`;
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field }) => (
        <Field orientation="horizontal" className="items-start justify-between gap-6 rounded-lg border p-4">
          <div className="space-y-1">
            <FieldLabel htmlFor={id}>{label}</FieldLabel>
            {description && <FieldDescription>{description}</FieldDescription>}
          </div>
          <Switch id={id} checked={Boolean(field.value)} onCheckedChange={field.onChange} />
        </Field>
      )}
    />
  );
}

export function SelectField<T extends FieldValues>({
  form,
  name,
  label,
  description,
  options,
}: Base<T> & { options: { value: string; label: string }[] }) {
  const errors = errorOf(form, name);
  const id = `field-${name}`;
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field }) => (
        <Field data-invalid={Boolean(errors)}>
          <FieldLabel htmlFor={id}>{label}</FieldLabel>
          <Select value={field.value} onValueChange={field.onChange}>
            <SelectTrigger id={id} className="w-full" aria-invalid={Boolean(errors)}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {description && !errors && <FieldDescription>{description}</FieldDescription>}
          <FieldError errors={errors} />
        </Field>
      )}
    />
  );
}

export function CheckboxGroupField<T extends FieldValues>({
  form,
  name,
  label,
  options,
}: Base<T> & { options: { value: string; label: string }[] }) {
  const errors = errorOf(form, name);
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field }) => {
        const value: string[] = field.value ?? [];
        return (
          <Field data-invalid={Boolean(errors)}>
            <FieldLabel>{label}</FieldLabel>
            <div className="flex flex-wrap gap-4">
              {options.map((o) => {
                const id = `field-${name}-${o.value}`;
                return (
                  <label key={o.value} htmlFor={id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      id={id}
                      checked={value.includes(o.value)}
                      onCheckedChange={(checked) =>
                        field.onChange(checked ? [...value, o.value] : value.filter((v) => v !== o.value))
                      }
                    />
                    {o.label}
                  </label>
                );
              })}
            </div>
            <FieldError errors={errors} />
          </Field>
        );
      }}
    />
  );
}

export function FormRootError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
    >
      {message}
    </div>
  );
}
