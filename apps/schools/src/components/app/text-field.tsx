import { Field, FieldError, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { type ComponentProps, useId } from "react";

/** One box to type in, a day or a number included, under the words that say what goes there. */
export function TextField({
  label,
  onChange,
  problem,
  ...input
}: Omit<ComponentProps<typeof Input>, "id" | "onChange"> & {
  label: React.ReactNode;
  onChange: (typed: string) => void;
  /** Why what was typed can't be used, under the box. */
  problem?: string | null;
}) {
  const id = useId();
  const problemId = `${id}-problem`;

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        aria-describedby={problem ? problemId : undefined}
        aria-invalid={Boolean(problem)}
        id={id}
        onChange={(event) => onChange(event.target.value)}
        {...input}
      />
      {problem && <FieldError id={problemId}>{problem}</FieldError>}
    </Field>
  );
}
