import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type SupportedLocale } from "@zoonk/utils/locale";

type Words = LawCard["name"];

export function readWords(words: Words, locale: SupportedLocale): string {
  return words[locale] ?? words.en;
}

/** Who a law most often means, for a line that has room for one. */
export function readPeople({ groups: [first] }: LawCard, locale: SupportedLocale): string {
  return first ? readWords(first.who, locale) : "";
}
