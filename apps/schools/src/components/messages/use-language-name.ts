"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";

/** "Spanish", in the reader's language, for any language a family writes in. */
export function useLanguageName() {
  const locale = useAppLocale();
  const names = new Intl.DisplayNames([locale], { type: "language" });
  return (language: string): string => names.of(language) ?? language;
}
