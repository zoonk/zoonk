import { getTaughtRegion, getVarietyName, isLanguageRegion } from "@zoonk/utils/language-regions";
import { getLanguageName } from "@zoonk/utils/languages";

const PROMPT_LANGUAGE_NAMES: Record<string, string> = {
  de: "Deutsch",
  en: "US English",
  es: "Español de México",
  fr: "Français",
  it: "Italiano",
  ja: "日本語",
  ko: "한국어",
  pl: "Polski",
  pt: "Português Brasileiro",
  tr: "Türkçe",
};

/**
 * A country's variety of the language, in its own language ("Español (Argentina)"): a learner's
 * country for the language they practice, or the country a course is written for. Null without
 * one, for a country that doesn't speak the language, or for the language's own country, which its
 * own name already says, so those prompts stay as they were.
 */
export function getPromptVarietyName({
  language,
  region,
}: {
  language: string;
  region?: string | null;
}): string | null {
  return region && region !== getTaughtRegion(language) && isLanguageRegion({ language, region })
    ? getVarietyName({ language, region, userLanguage: language })
    : null;
}

export function getPromptLanguageName(params: {
  language: string;
  region?: string | null;
  userLanguage?: string;
}): string {
  return (
    getPromptVarietyName(params) ??
    PROMPT_LANGUAGE_NAMES[params.language] ??
    getFallbackLanguageName(params)
  );
}

export function getLanguagePromptContext(params: {
  targetLanguage: string;
  targetRegion?: string | null;
  userLanguage: string;
}) {
  return {
    targetLanguageName: getPromptLanguageName({
      language: params.targetLanguage,
      region: params.targetRegion,
      userLanguage: params.userLanguage,
    }),
    userLanguageName: getPromptLanguageName({ language: params.userLanguage }),
  };
}

/**
 * Fills `{{TARGET_LANGUAGE}}` and `{{LEARNER_LANGUAGE}}` with the names, so a rule names its
 * language: told only to look up a `LEARNER_LANGUAGE` input, GPT-6 Luna wrote an English learner's
 * text in another language. A prompt with no practiced language passes no `targetLanguage`;
 * `learnerRegion` is the country content in the learner's language is written for.
 */
export function fillPromptLanguages({
  learnerLanguage,
  learnerRegion,
  targetLanguage,
  targetRegion,
  template,
}: {
  learnerLanguage: string;
  learnerRegion?: string | null;
  targetLanguage?: string;
  targetRegion?: string | null;
  template: string;
}): string {
  const learnerLanguageName = getPromptLanguageName({
    language: learnerLanguage,
    region: learnerRegion,
  });

  const withLearner = template.replaceAll("{{LEARNER_LANGUAGE}}", () => learnerLanguageName);

  if (!targetLanguage) {
    return withLearner;
  }

  const targetLanguageName = getPromptLanguageName({
    language: targetLanguage,
    region: targetRegion,
    userLanguage: learnerLanguage,
  });

  return withLearner.replaceAll("{{TARGET_LANGUAGE}}", () => targetLanguageName);
}

function getFallbackLanguageName(params: { language: string; userLanguage?: string }): string {
  if (params.userLanguage) {
    return getLanguageName({ targetLanguage: params.language, userLanguage: params.userLanguage });
  }

  return getLanguageName({ targetLanguage: params.language });
}
