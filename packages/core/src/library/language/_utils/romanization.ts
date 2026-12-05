import { hasLatinLetter, isWrittenInLatin } from "@zoonk/utils/languages";
import {
  SCRIPT_NAMES,
  findOtherScriptTwins,
  getOtherScript,
  getStoredScript,
  inReadingScript,
  listOtherScriptWords,
} from "@zoonk/utils/reading-script";

/**
 * A romanization spells text of another script in Latin letters. Text already in Latin letters
 * takes none, whatever script its language usually uses: Serbian "čaj" shown with "čaj" under it
 * reads the same line twice.
 */
export function isRomanizationOf({
  romanization,
  text,
}: {
  romanization: string;
  text: string;
}): boolean {
  return !isWrittenInLatin(text) && isWrittenInLatin(romanization) && hasLatinLetter(romanization);
}

export const ROMANIZATION_RULE =
  'romanization spells text of another script in Latin letters ("чај" is "čaj"). Text already in Latin letters takes null.';

export function romanizationProblem({
  current,
  sent,
  text,
}: {
  current: string | null;
  sent?: string | null;
  text: string;
}): string | null {
  const romanization = sent === undefined ? current : sent;
  return romanization && !isRomanizationOf({ romanization, text }) ? ROMANIZATION_RULE : null;
}

export function computesRomanization(language: string): boolean {
  return getOtherScript(language) === "Latn";
}

/**
 * The romanization stored with `text`. A language stored in one script and read in Latin letters
 * too (Serbian) takes the conversion, whatever a writer sent, so it always matches what a Latin
 * reader sees; any other language keeps the one written.
 */
export function toStoredRomanization({
  language,
  romanization,
  text,
}: {
  language: string;
  romanization: string | null;
  text: string;
}): string | null {
  if (!computesRomanization(language)) {
    return romanization;
  }

  const converted = inReadingScript({ language, script: "Latn", text });
  return isRomanizationOf({ romanization: converted, text }) ? converted : null;
}

/** What a writer is told when it sends a romanization code writes from the text. */
export function computedRomanizationRule(converted: string | null): string {
  return `romanization is the text converted to Latin letters, ${converted ? `"${converted}"` : "null"}.`;
}

export function isInStoredScript({ language, text }: { language: string; text: string }): boolean {
  return listOtherScriptWords({ language, text }).length === 0;
}

function quoteAll(words: readonly string[]): string {
  return [...new Set(words)].map((word) => `"${word}"`).join(", ");
}

/**
 * Text in a language stored in one of its two scripts (Serbian in Cyrillic) is written only in that
 * script: a learner who reads the other one gets it converted. `texts` are the fields written in the
 * language; `tiles` are the choices of one screen, which must still look different once converted.
 * Null when they follow the rule or the language has one script.
 */
export function scriptProblem({
  language,
  texts,
  tiles = [],
}: {
  language: string;
  texts: readonly string[];
  tiles?: readonly string[];
}): string | null {
  const stored = getStoredScript(language);
  const other = getOtherScript(language);

  if (!stored || !other) {
    return null;
  }

  const strays = texts.flatMap((text) => listOtherScriptWords({ language, text }));

  if (strays.length > 0) {
    return `${quoteAll(strays)} ${strays.length === 1 ? "is" : "are"} written in ${SCRIPT_NAMES[other]} letters. Write every word of this language in ${SCRIPT_NAMES[stored]}: learners who read ${SCRIPT_NAMES[other]} letters get it converted.`;
  }

  const twins = findOtherScriptTwins({ language, words: tiles });

  return twins
    ? `"${twins[0]}" and "${twins[1]}" read the same in ${SCRIPT_NAMES[other]} letters, so a learner reading them that way can't tell these choices apart. Replace one of them.`
    : null;
}
