"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getPathname, usePathname } from "@zoonk/learner-web/i18n/navigation";
import { rememberLocale } from "@zoonk/learner-web/i18n/remember-locale";
import { LanguageMenu } from "@zoonk/ui/components/language-menu";

export function SiteLanguages({ label }: { label: string }) {
  return (
    <LanguageMenu
      current={useAppLocale()}
      getPathname={getPathname}
      label={label}
      onPick={rememberLocale}
      pathname={usePathname()}
    />
  );
}
