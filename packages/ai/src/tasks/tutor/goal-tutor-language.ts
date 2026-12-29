import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";

/**
 * Names the answer's language and keeps only that language's app names, so it never borrows
 * another's: English answers used "Hoje" and "aulas" when both were in the prompt, and told only to
 * match the message's language, a Portuguese learner got Spanish for a message that quoted Italian.
 * The variety's rules stay only for a learner who chose a country.
 */
export function selectTutorLanguage({
  language,
  languageGoal = false,
  practitioner = false,
  targetLanguage,
  template,
  variety,
}: {
  language: string;
  /** Its chapters are situations the learner can put in their own order. */
  languageGoal?: boolean;
  practitioner?: boolean;
  targetLanguage?: string | null;
  template: string;
  variety: boolean;
}): string {
  const locales = Object.fromEntries(
    SUPPORTED_LOCALES.map((locale) => [locale, locale === language]),
  );

  const selected = selectPromptVariants({
    template,
    variants: { ...locales, general: !practitioner, language: languageGoal, practitioner, variety },
  });

  return fillPromptLanguages({
    learnerLanguage: language,
    letters: "onRequest",
    targetLanguage: targetLanguage ?? undefined,
    template: selected,
  });
}
