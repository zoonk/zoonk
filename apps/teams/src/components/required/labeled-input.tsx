"use client";

import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { useId } from "react";

export function LabeledInput({
  label,
  onChange,
  ...input
}: { label: string; onChange: (typed: string) => void } & Pick<
  React.ComponentProps<typeof Input>,
  "inputMode" | "max" | "maxLength" | "min" | "type" | "value"
>) {
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} onChange={(event) => onChange(event.target.value)} {...input} />
    </Field>
  );
}
