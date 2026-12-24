"use client";

import { type LawPath } from "@/lib/laws";
import { type OpenPath } from "@/lib/site-paths";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { rememberLocale } from "@zoonk/learner-web/i18n/remember-locale";
import { LanguageMenu } from "@zoonk/ui/components/language-menu";
import { LOCALE_LABELS, SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";

/** The page says its own `path`: built in another currency, its address isn't the one in the browser. */
export function SiteLanguages({
  label,
  locales = SUPPORTED_LOCALES,
  path,
}: {
  label: string;
  locales?: readonly SupportedLocale[];
  path: LawPath | OpenPath;
}) {
  return (
    <LanguageMenu
      choices={locales.map((locale) => ({
        href: getPathname({ forcePrefix: true, href: path, locale }),
        label: LOCALE_LABELS[locale],
        locale,
      }))}
      current={useAppLocale()}
      label={label}
      onPick={rememberLocale}
    />
  );
}
