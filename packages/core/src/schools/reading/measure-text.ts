import { getBaseLanguage } from "@zoonk/utils/languages";
import { countWords } from "@zoonk/utils/string";

const SENTENCE_END = /[.!?…]+/u;
const WORD = /[\p{L}\p{M}’']+/gu;

/** Spelling rules, right for about nine words in ten, which is enough for an average over a whole text. */
function countEnglishSyllables(word: string): number {
  const letters = word
    .toLowerCase()
    .replaceAll(/[^a-z]/gu, "")
    .replace(/(?:(?<![aeiouylsxz]|[cs]h)es|(?<![aeiouytd])ed|(?<![aeiouyl])e)$/u, "")
    .replace(/^y/u, "");

  return Math.max(1, letters.match(/[aeiouy]{1,2}/gu)?.length ?? 0);
}

const SILENT_U = /(?<=[qg])u(?=[eiéêí])/gu;
const GLIDE_U = /(?<=[qg])u(?=[aoáâãóôõ])/gu;
const RISING_END = /(?<=[áéíóúâêô].*[^aeiouáéíóúâêôãõ])[iu][aeo](?=s?$)/u;
const NASAL_PAIR = /ão|ãe|õe/gu;
const FALLING_PAIR = /[aeoáéóâêô][iu]|ui|iu/gu;
const VOWEL = /[aeiouáéíóúâêôàãõü]/gu;

/** One for each vowel that's a syllable's own. A pair that slides ("pai", "mão") counts once. */
function countPortugueseSyllables(word: string): number {
  const vowels = word
    .toLowerCase()
    .replaceAll(SILENT_U, "")
    .replaceAll(GLIDE_U, "")
    .replace(RISING_END, "a")
    .replaceAll(NASAL_PAIR, "a")
    .replaceAll(FALLING_PAIR, "a");

  return Math.max(1, vowels.match(VOWEL)?.length ?? 0);
}

type Measure = {
  countSyllables: (word: string) => number;
  name: string;
  weights: {
    /** Taken off the sum. */
    less: number;
    /** For each word of an average sentence. */
    sentence: number;
    /** For each syllable of an average word. */
    word: number;
  };
};

/** Each gives about the year of school a text is for, counting from the first. */
const MEASURES: Readonly<Record<string, Measure>> = {
  /** Kincaid and others, 1975. */
  en: {
    countSyllables: countEnglishSyllables,
    name: "Flesch-Kincaid",
    weights: { less: 15.59, sentence: 0.39, word: 11.8 },
  },
  /** Moreno and others, 2022: https://arxiv.org/abs/2203.12135 */
  pt: {
    countSyllables: countPortugueseSyllables,
    name: "Flesch-Kincaid (pt)",
    weights: { less: 18, sentence: 0.36, word: 10.4 },
  },
};

/** How hard a text is to read, by the formula published for its language. Null where we have none. */
export function measureText({
  language,
  text,
}: {
  language: string;
  text: string;
}): { level: number; measure: string; words: number } | null {
  const measure = MEASURES[getBaseLanguage(language)];
  const words = countWords(text);

  if (!measure || words === 0) {
    return null;
  }

  const sentences = text.split(SENTENCE_END).filter((part) => /\p{L}/u.test(part)).length;
  const spoken = text.match(WORD) ?? [];
  const syllables = spoken.reduce((sum, word) => sum + measure.countSyllables(word), 0);
  const { less, sentence, word } = measure.weights;
  const level = sentence * (words / sentences) + word * (syllables / words) - less;

  return { level: Number(level.toFixed(1)), measure: measure.name, words };
}
