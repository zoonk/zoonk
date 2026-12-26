"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";

/** A name in the reader's language when the place wrote it there, else as the place says it. */
export function useLocalName(languages: readonly string[]) {
  const locale = useAppLocale();

  return (name: Record<string, string>): string => {
    const known = [locale, ...languages, "en"].find((language) => name[language]);
    return (known && name[known]) || (Object.values(name)[0] ?? "");
  };
}
