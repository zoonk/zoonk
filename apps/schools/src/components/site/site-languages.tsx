"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getPathname, usePathname } from "@zoonk/learner-web/i18n/navigation";
import { rememberLocale } from "@zoonk/learner-web/i18n/remember-locale";
import { LanguageMenu } from "@zoonk/ui/components/language-menu";
import { LOCALE_LABELS, SUPPORTED_LOCALES } from "@zoonk/utils/locale";

export function SiteLanguages({ label }: { label: string }) {
  const pathname = usePathname();

  return (
    <LanguageMenu
      choices={SUPPORTED_LOCALES.map((locale) => ({
        href: getPathname({ forcePrefix: true, href: pathname, locale }),
        label: LOCALE_LABELS[locale],
        locale,
      }))}
      current={useAppLocale()}
      label={label}
      onPick={rememberLocale}
    />
  );
}
