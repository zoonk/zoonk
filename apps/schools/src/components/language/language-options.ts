import "server-only";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { TTS_SUPPORTED_LANGUAGE_CODES, getLanguageName } from "@zoonk/utils/languages";

export async function languageOptions() {
  const userLanguage = await getAppLocale();

  return TTS_SUPPORTED_LANGUAGE_CODES.map((targetLanguage) => ({
    code: targetLanguage,
    name: getLanguageName({ targetLanguage, userLanguage }),
  })).toSorted((a, b) => a.name.localeCompare(b.name, userLanguage));
}
export type LanguageOptions = Awaited<ReturnType<typeof languageOptions>>;
