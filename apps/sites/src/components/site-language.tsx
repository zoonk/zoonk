"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { usePathname } from "@zoonk/learner-web/i18n/navigation";
import { switchLanguage } from "@zoonk/learner-web/i18n/switch-language";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { safeAsync } from "@zoonk/utils/error";
import { LOCALE_LABELS, type SupportedLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

/** The languages the company offers, each named in itself. */
export function SiteLanguage({ languages }: { languages: readonly SupportedLocale[] }) {
  const t = useExtracted();
  const language = useAppLocale();
  const pathname = usePathname();
  const [busy, startTransition] = useTransition();

  return (
    <NativeSelect
      aria-busy={busy}
      aria-label={t({
        description: "[language-label] Label for choosing the app language.",
        message: "Language",
      })}
      onChange={(event) => {
        const chosen = languages.find((option) => option === event.target.value);

        if (chosen) {
          startTransition(async () => {
            await safeAsync(() => switchLanguage({ href: pathname, locale: chosen }));
          });
        }
      }}
      size="sm"
      value={language}
    >
      {languages.map((option) => (
        <NativeSelectOption key={option} lang={option} value={option}>
          {LOCALE_LABELS[option]}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
