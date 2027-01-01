import { SUPPORTED_LOCALES, type SupportedLocale, getContentLocale } from "@zoonk/utils/locale";
import { findLanguage } from "../people/read-language";

/** The languages a course can be read in, the ones most of these people speak at home first. */
export function sortReaderLanguages(
  people: readonly { languages: readonly string[] }[],
): SupportedLocale[] {
  const spoken = people.flatMap(({ languages }) => [
    ...new Set(languages.map((said) => getContentLocale(findLanguage([said]) ?? ""))),
  ]);

  const count = (locale: SupportedLocale) => spoken.filter((one) => one === locale).length;
  return SUPPORTED_LOCALES.toSorted((first, second) => count(second) - count(first));
}
