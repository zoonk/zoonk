import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useId } from "react";

const MAX_NAME = 80;

/** Whoever is on this screen says who they are. */
export function NameField({
  children,
  maxLength = MAX_NAME,
  onChange,
  value,
}: {
  /** Under the field. */
  children?: React.ReactNode;
  maxLength?: number;
  onChange: (name: string) => void;
  value: string;
}) {
  const t = useExtracted();
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{t("Your name")}</FieldLabel>
      <Input
        autoComplete="name"
        id={id}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        value={value}
      />
      {children}
    </Field>
  );
}
