import { getTaughtRegion, getVarietyName, isLanguageRegion } from "@zoonk/utils/language-regions";
import { getBaseLanguage, getLanguageName } from "@zoonk/utils/languages";
import { SCRIPT_NAMES, getOtherScript, getStoredScript } from "@zoonk/utils/reading-script";
import { selectPromptVariants } from "./prompt-variants";
import storedScriptPrompt from "./stored-script.prompt.md";
import taughtVarietyPrompt from "./taught-variety.prompt.md";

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
 * Languages whose everyday speech differs so much from the form foreigners are taught that a model
 * asked for "Arabic" writes either, or both in one lesson.
 */
const TAUGHT_VARIETIES: Record<string, { other: string; taught: string }> = {
  ar: {
    other: "a spoken dialect (Levantine, Egyptian, Gulf or Maghrebi)",
    taught: "Modern Standard Arabic",
  },
  fa: {
    other: "Tehran's everyday speech spelled as it sounds (“حالتون چطوره؟”)",
    taught: "standard Iranian Persian, spelled in full (“حالتان چطور است؟”)",
  },
  ta: {
    other: "spoken Tamil spelled as it sounds (“நல்லா இருக்கேன்”)",
    taught: "standard written Tamil (“நன்றாக இருக்கிறேன்”)",
  },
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
    getLanguageName({ targetLanguage: params.language, userLanguage: params.userLanguage })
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
 * How a prompt treats the letters of a language stored in one of its two scripts: content never
 * teaches them, a tutor answers when asked, and an alphabet lesson teaches them without the rule.
 */
export type LettersRule = "avoid" | "onRequest" | "teach";

/** How a name from another script is spelled, as an example the rule can show. */
const FOREIGN_NAME_EXAMPLES: Partial<Record<string, string>> = { sr: "New York is Њујорк" };

/**
 * Shared content in a language written in two scripts is stored in one, which a learner reading the
 * other gets converted, so its writers never see the learner's choice.
 */
function appendStoredScriptRule({
  letters = "avoid",
  targetLanguage,
  template,
}: {
  letters?: LettersRule;
  targetLanguage: string;
  template: string;
}): string {
  const stored = getStoredScript(targetLanguage);
  const other = getOtherScript(targetLanguage);

  if (!stored || !other || letters === "teach") {
    return template;
  }

  const example = FOREIGN_NAME_EXAMPLES[getBaseLanguage(targetLanguage)];

  const rule = selectPromptVariants({
    template: storedScriptPrompt,
    variants: { avoidLetters: letters === "avoid", lettersOnRequest: letters === "onRequest" },
  })
    .replaceAll("{{STORED_SCRIPT}}", SCRIPT_NAMES[stored])
    .replaceAll("{{OTHER_SCRIPT}}", SCRIPT_NAMES[other])
    .replace("{{FOREIGN_NAME}}", example ? ` (${example})` : "");

  return `${template.trimEnd()}\n\n${rule}`;
}

/** Appends which form of the language is taught, unless the call already names a country's own. */
function appendTaughtVarietyRule({
  targetLanguage,
  targetRegion,
  template,
}: {
  targetLanguage: string;
  targetRegion?: string | null;
  template: string;
}): string {
  const variety = TAUGHT_VARIETIES[getBaseLanguage(targetLanguage)];

  if (!variety || getPromptVarietyName({ language: targetLanguage, region: targetRegion })) {
    return template;
  }

  const rule = taughtVarietyPrompt
    .replaceAll("{{TAUGHT_VARIETY}}", variety.taught)
    .replaceAll("{{OTHER_VARIETY}}", variety.other);

  return `${template.trimEnd()}\n\n${rule}`;
}

/**
 * `template` with what every prompt that writes or judges the practiced language has to know of it:
 * the script it's stored in and the one form of it courses teach. `{{TARGET_LANGUAGE}}` is left to
 * fill, and a language with one script and one standard gets nothing.
 */
export function appendTargetLanguageRules({
  letters,
  targetLanguage,
  targetRegion,
  template,
}: {
  letters?: LettersRule;
  targetLanguage: string;
  targetRegion?: string | null;
  template: string;
}): string {
  return appendTaughtVarietyRule({
    targetLanguage,
    targetRegion,
    template: appendStoredScriptRule({ letters, targetLanguage, template }),
  });
}

/**
 * Fills `{{TARGET_LANGUAGE}}` and `{{LEARNER_LANGUAGE}}` with the names, so a rule names its
 * language: told only to look up a `LEARNER_LANGUAGE` input, GPT-6 Luna wrote an English learner's
 * text in another language. A prompt with no practiced language passes no `targetLanguage`;
 * `learnerRegion` is the country content in the learner's language is written for. The practiced
 * language's own rules come with it (`appendTargetLanguageRules`).
 */
export function fillPromptLanguages({
  learnerLanguage,
  learnerRegion,
  letters,
  targetLanguage,
  targetRegion,
  template,
}: {
  learnerLanguage: string;
  learnerRegion?: string | null;
  letters?: LettersRule;
  targetLanguage?: string;
  targetRegion?: string | null;
  template: string;
}): string {
  const learnerLanguageName = getPromptLanguageName({
    language: learnerLanguage,
    region: learnerRegion,
  });

  if (!targetLanguage) {
    return template.replaceAll("{{LEARNER_LANGUAGE}}", () => learnerLanguageName);
  }

  const withRule = appendTargetLanguageRules({ letters, targetLanguage, targetRegion, template });

  const withLearner = withRule.replaceAll("{{LEARNER_LANGUAGE}}", () => learnerLanguageName);

  const targetLanguageName = getPromptLanguageName({
    language: targetLanguage,
    region: targetRegion,
    userLanguage: learnerLanguage,
  });

  return withLearner.replaceAll("{{TARGET_LANGUAGE}}", () => targetLanguageName);
}
