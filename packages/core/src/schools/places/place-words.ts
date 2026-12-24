import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { DEFAULT_WORDS } from "./files/default-words";
import { type Place } from "./find-place";
import { type PlaceWords, type Words } from "./place-words-schema";

const FALLBACK: PlaceWords = DEFAULT_WORDS;

/** The place's own labels in one language, `terms` following how this school splits its year. */
export function getWords({
  language,
  place,
}: {
  language: string;
  place: Pick<Place, "terms" | "words">;
}): Words {
  return {
    ...DEFAULT_WORDS[DEFAULT_LOCALE],
    ...FALLBACK[language],
    ...place.words[language],
    ...place.terms[0]?.words?.[language],
  };
}

export function countTerms({
  count,
  language,
  words,
}: {
  count: number;
  language: string;
  words: Pick<Words, "terms">;
}): string {
  const form = words.terms[new Intl.PluralRules(language).select(count)] ?? words.terms.other ?? "";
  return form.replace("{count}", count.toLocaleString(language));
}
