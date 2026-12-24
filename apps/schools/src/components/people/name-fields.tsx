"use client";

import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useId } from "react";

type Part = { onChange: (value: string) => void; value: string };

/** Without a last name for a student whose school keeps no records here. */
export function NameFields({
  autoFocus = false,
  family,
  given,
}: {
  autoFocus?: boolean;
  family: Part | null;
  given: Part;
}) {
  const t = useExtracted();
  const id = useId();

  return (
    <>
      <Field>
        <FieldLabel htmlFor={`${id}-given`}>{t("First name")}</FieldLabel>
        <Input
          autoComplete="off"
          autoFocus={autoFocus}
          id={`${id}-given`}
          onChange={(event) => given.onChange(event.target.value)}
          required
          value={given.value}
        />
      </Field>
      {family && (
        <Field>
          <FieldLabel htmlFor={`${id}-family`}>{t("Last name")}</FieldLabel>
          <Input
            autoComplete="off"
            id={`${id}-family`}
            onChange={(event) => family.onChange(event.target.value)}
            value={family.value}
          />
        </Field>
      )}
    </>
  );
}
