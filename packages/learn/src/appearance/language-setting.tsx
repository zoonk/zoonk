"use client";

import { NativeSelectOption } from "@zoonk/ui/components/native-select";
import {
  LOCALE_LABELS,
  SUPPORTED_LOCALES,
  type SupportedLocale,
  isValidLocale,
} from "@zoonk/utils/locale";
import { LanguagesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SelectRow } from "../_components/select-row";
import { useAppLocale } from "../_utils/locale";

/** Each language is named in itself, so anyone can find theirs. */
export function LanguageSetting({
  languages = SUPPORTED_LOCALES,
  onChange,
}: {
  /** Only these are offered, on a site that isn't read in every one. */
  languages?: readonly SupportedLocale[];
  onChange: (locale: SupportedLocale) => void;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <SelectRow
      icon={<LanguagesIcon />}
      label={t("App language")}
      onChange={(value) => {
        if (isValidLocale(value)) {
          onChange(value);
        }
      }}
      shown={LOCALE_LABELS[locale]}
      value={locale}
    >
      {languages.map((option) => (
        <NativeSelectOption key={option} lang={option} value={option}>
          {LOCALE_LABELS[option]}
        </NativeSelectOption>
      ))}
    </SelectRow>
  );
}
