import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { DEFAULT_WORDS } from "./files/default-words";
import { type Place } from "./find-place";
import { type Localized } from "./place-schema";
import { type PlaceWords, type Words } from "./place-words-schema";

const FALLBACK: PlaceWords = DEFAULT_WORDS;

/** A name reads in the person's language when the place wrote it there, else as the place says it. */
export function readName({
  language,
  languages,
  name,
}: {
  language: string;
  languages: string[];
  name: Localized;
}): string {
  const known = [language, ...languages, DEFAULT_LOCALE].find((tag) => name[tag]);
  return (known && name[known]) || Object.values(name)[0] || "";
}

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
