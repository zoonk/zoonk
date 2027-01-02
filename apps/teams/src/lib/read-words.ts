import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type SupportedLocale } from "@zoonk/utils/locale";

type Words = LawCard["name"];

export function readWords(words: Words, locale: SupportedLocale): string {
  return words[locale] ?? words.en;
}
