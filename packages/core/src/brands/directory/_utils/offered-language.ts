import { type Filter } from "@zoonk/db";

/**
 * A company that turned a language off keeps its words, for when it's back, and shows none of them.
 * A brand nobody claimed has turned nothing off.
 */
export function offersLanguage(language: string): Filter<"organizations"> {
  return {
    OR: [
      { brandSite: false },
      { brandSite: { claimedAt: { isNull: true } } },
      { brandSite: { languages: { arrayContains: [language] } } },
    ],
  };
}

/** What a brand's pages say of its products in a language it offers. */
export const productWordsIn = (language: string) =>
  ({
    columns: { about: true, line: true },
    where: { language, product: { organization: offersLanguage(language) } },
  }) as const;
