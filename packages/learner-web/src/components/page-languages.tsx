"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LanguageMenu } from "@zoonk/ui/components/language-menu";
import { LOCALE_LABELS, SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { getPathname } from "../i18n/navigation";
import { rememberLocale } from "../i18n/remember-locale";

/** Opens the page at `href` in another language. */
export function PageLanguages({
  href,
  label,
  locales = SUPPORTED_LOCALES,
}: {
  href: string;
  label: string;
  locales?: readonly SupportedLocale[];
}) {
  return (
    <LanguageMenu
      choices={locales.map((locale) => ({
        href: getPathname({ forcePrefix: true, href, locale }),
        label: LOCALE_LABELS[locale],
        locale,
      }))}
      current={useAppLocale()}
      label={label}
      onPick={rememberLocale}
    />
  );
}
