"use client";

import { useMemo } from "react";
import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";

/** IANA time zone picker (native select: fast with ~400 options, keyboard searchable). */
export function TimezoneField<T extends FieldValues>({
  form,
  name,
  label = "Campaign time zone",
  description = "Public dates are shown in this zone. You enter dates in your own local time.",
}: {
  form: UseFormReturn<T>;
  name: Path<T>;
  label?: string;
  description?: string;
}) {
  const zones = useMemo(() => {
    try {
      return Intl.supportedValuesOf("timeZone");
    } catch {
      return ["UTC"];
    }
  }, []);
  const id = `field-${name}`;
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <select
        id={id}
        className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
        {...form.register(name)}
      >
        {!zones.includes("UTC") && <option value="UTC">UTC</option>}
        {zones.map((z) => (
          <option key={z} value={z}>
            {z.replaceAll("_", " ")}
          </option>
        ))}
      </select>
      <FieldDescription>{description}</FieldDescription>
    </Field>
  );
}
