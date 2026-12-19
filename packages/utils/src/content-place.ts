import { getLanguageCountry, getTaughtCountry, isCountryCode } from "./countries";
import { getContentLocale, getFormattingLocale } from "./locale";

export type ContentPlace = {
  language: string;
  /**
   * The country the content is set in; null is the language's own country, for content learners of
   * every country share.
   */
  country: string | null;
  /** The language practiced: without a country of its own, content happens where it's spoken. */
  targetLanguage?: string | null;
};

/**
 * The one decision of which country content is set in: its own when it names one (an exam's, such
 * as DELE's Spain). Otherwise a language course, which is general, happens where its language is
 * spoken, whatever language its learners read, and other content in the country its language has
 * always been written for. Null when there's no such country.
 */
export function resolveContentCountry({
  country,
  language,
  targetLanguage,
}: ContentPlace): string | null {
  if (country && isCountryCode(country)) {
    return country;
  }

  return targetLanguage ? getTaughtCountry(targetLanguage) : getLanguageCountry(language);
}

/**
 * The locale content writes its numbers, money and dates in, so what reads them back reads them the
 * way they were written: the language's own country formats as the language always has, any other
 * as the language does there (Spanish set in Spain writes 2.400,5; plain Spanish, Mexico's, 2,400.5).
 */
export function getContentFormattingLocale(place: ContentPlace): string {
  const locale = getContentLocale(place.language);
  const country = resolveContentCountry(place);

  if (!locale || !country || country === getLanguageCountry(locale)) {
    return getFormattingLocale(locale ?? place.language);
  }

  return `${locale}-${country}`;
}
