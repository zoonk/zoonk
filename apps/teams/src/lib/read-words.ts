import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type SupportedLocale } from "@zoonk/utils/locale";

type Words = LawCard["name"];

export function readWords(words: Words, locale: SupportedLocale): string {
  return words[locale] ?? words.en;
}

/** Who a law means, for a line that has room for one group. Without an id, the one most companies mean. */
export function readPeople(
  { groups }: LawCard,
  { groupId, locale }: { groupId?: string; locale: SupportedLocale },
): string {
  const group = groups.find(({ id }) => id === groupId) ?? groups[0];
  return group ? readWords(group.who, locale) : "";
}
