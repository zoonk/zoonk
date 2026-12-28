"use client";

import { AppMessages } from "@/i18n/app-messages/app-messages";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { Suspense } from "react";

/**
 * Says our own words in the language of what's inside, whatever the menu's: a handout, a printed test or an activity
 * is one text for whoever gets it. Only client components inside it hear of the other language.
 */
export function InLanguage({
  children,
  language,
}: {
  children: React.ReactNode;
  language: string;
}) {
  const locale = getSupportedLocaleFromLanguage(language);

  return useAppLocale() === locale ? (
    children
  ) : (
    <Suspense fallback={null}>
      <AppMessages locale={locale}>{children}</AppMessages>
    </Suspense>
  );
}
