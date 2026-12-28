"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { useId } from "react";

/** What an adult reads, which every message to them is put in. */
export function LanguageField({
  onChange,
  value,
}: {
  onChange: (language: string) => void;
  value: string;
}) {
  const t = useExtracted();
  const id = useId();
  const names = new Intl.DisplayNames(useAppLocale(), { type: "language" });

  return (
    <Field>
      <FieldLabel htmlFor={id}>{t("They read")}</FieldLabel>
      <NativeSelect id={id} onChange={(event) => onChange(event.target.value)} value={value}>
        {SUPPORTED_LOCALES.map((code) => (
          <NativeSelectOption key={code} value={code}>
            {names.of(code)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}
