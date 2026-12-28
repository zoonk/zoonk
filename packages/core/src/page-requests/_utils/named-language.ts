import {
  TTS_SUPPORTED_LANGUAGE_CODES,
  getBaseLanguage,
  getLanguageName,
} from "@zoonk/utils/languages";
import { normalizeString } from "@zoonk/utils/string";

/**
 * The foreign language a course name is ("Inglês", "English"), since a language has one course and
 * it's never found by title. The page's own language is a school subject, as any other.
 */
export function findNamedLanguage({
  language,
  name,
}: {
  language: string;
  name: string;
}): string | null {
  const typed = normalizeString(name);

  return (
    TTS_SUPPORTED_LANGUAGE_CODES.find(
      (code) =>
        code !== getBaseLanguage(language) &&
        [language, "en", code].some(
          (userLanguage) =>
            normalizeString(getLanguageName({ targetLanguage: code, userLanguage })) === typed,
        ),
    ) ?? null
  );
}
