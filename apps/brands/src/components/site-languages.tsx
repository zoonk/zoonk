"use client";

import { getPathname, usePathname } from "@/i18n/navigation";
import { useAppLocale } from "@/i18n/use-app-locale";
import { LanguageMenu } from "@zoonk/ui/components/language-menu";

/** The proxy saves the language of the page a link opens, English's under its own code included. */
export function SiteLanguages({ label }: { label: string }) {
  return (
    <LanguageMenu
      current={useAppLocale()}
      getPathname={getPathname}
      label={label}
      pathname={usePathname()}
    />
  );
}
