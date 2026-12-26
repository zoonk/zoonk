import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { type ComponentProps, useId } from "react";

/** One box to type in, a day or a number included, under the words that say what goes there. */
export function TextField({
  label,
  onChange,
  ...input
}: Omit<ComponentProps<typeof Input>, "id" | "onChange"> & {
  label: React.ReactNode;
  onChange: (typed: string) => void;
}) {
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} onChange={(event) => onChange(event.target.value)} {...input} />
    </Field>
  );
}
