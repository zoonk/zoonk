"use client";

import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";

/** Where a student is looked for by name, over the rows of who was found. */
export function StudentNameField({
  onChange,
  value,
}: {
  onChange: (value: string) => void;
  value: string;
}) {
  const t = useExtracted();

  return (
    <Input
      aria-label={t("Student’s name")}
      autoComplete="off"
      onChange={(event) => onChange(event.target.value)}
      placeholder={t("Student’s name")}
      type="search"
      value={value}
    />
  );
}
