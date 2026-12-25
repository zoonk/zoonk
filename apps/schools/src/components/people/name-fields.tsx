"use client";

import { TextField } from "@/components/app/text-field";
import { useExtracted } from "next-intl";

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

  return (
    <>
      <TextField
        autoComplete="off"
        autoFocus={autoFocus}
        label={t("First name")}
        onChange={given.onChange}
        required
        value={given.value}
      />
      {family && (
        <TextField
          autoComplete="off"
          label={t("Last name")}
          onChange={family.onChange}
          value={family.value}
        />
      )}
    </>
  );
}
