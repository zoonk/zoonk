"use client";

import { getPathname, usePathname } from "@/i18n/navigation";
import { useAppLocale } from "@/i18n/use-app-locale";
import { LanguageMenu } from "@zoonk/ui/components/language-menu";
import { LOCALE_LABELS, SUPPORTED_LOCALES } from "@zoonk/utils/locale";

/** The proxy saves the language of the page a link opens, English's under its own code included. */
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
    />
  );
}
