import {
  PRACTICE_PROMPT_CHARACTERS,
  countScreenCharacters,
} from "@zoonk/ai/tasks/_utils/screen-length";
import { type ContentStage } from "@zoonk/db/enums";
import { replaceMath } from "@zoonk/utils/math-spans";
import { getFirstSentence } from "@zoonk/utils/string";

/**
 * Lessons are read by everyone in short sentences. On the pipeline eval's 10 lessons (Dec 2026),
 * the longest English sentence had 26 words and the longest Portuguese one 31, and a limit at 25
 * sent normal screens to a $0.13 fix round, so the check catches only what's clearly long.
 * Languages that pack meaning into longer words (German, Polish, Turkish, Russian) get fewer words;
 * scripts without spaces are counted in characters.
 */
const MAX_SENTENCE_WORDS: Readonly<Record<string, number>> = {
  de: 26,
  en: 30,
  es: 33,
  fr: 33,
  it: 33,
  ko: 22,
  pl: 24,
  pt: 33,
  ru: 24,
  tr: 24,
};

const DEFAULT_MAX_WORDS = 30;

/** A younger reader loses a sentence sooner, in every language alike. */
const STAGE_SHARE: Readonly<Record<ContentStage, number>> = { children: 0.6, youngTeens: 0.75 };

const MAX_SENTENCE_CHARACTERS: Readonly<Record<string, number>> = { ja: 80, zh: 60 };

const SENTENCE_END = /(?<=[.!?…。！？])\s*/u;
const WORD = /[\p{L}\p{N}]/u;
const WORD_CHARACTERS = /[\p{L}\p{N}]/gu;

/** Quoted language the lesson studies is kept as it is, so it never counts against the sentence. */
const QUOTED = /“[^”]*”|"[^"]*"|«[^»]*»|„[^“”]*[“”]|「[^」]*」/gu;

function countWords(sentence: string): number {
  return sentence.split(/\s+/u).filter((word) => WORD.test(word)).length;
}

function countCharacters(sentence: string): number {
  return sentence.match(WORD_CHARACTERS)?.length ?? 0;
}

function baseLanguage(language: string): string {
  return language.split("-")[0]?.toLowerCase() ?? language;
}

type Reading = { language: string; stage?: ContentStage | null };

function isLong({ language, sentence, stage }: Reading & { sentence: string }): boolean {
  const unquoted = sentence.replaceAll(QUOTED, "x");
  const characters = MAX_SENTENCE_CHARACTERS[language];
  const share = stage ? STAGE_SHARE[stage] : 1;

  return characters === undefined
    ? countWords(unquoted) > (MAX_SENTENCE_WORDS[language] ?? DEFAULT_MAX_WORDS) * share
    : countCharacters(unquoted) > characters * share;
}

export function findLongSentences({ language, stage, text }: Reading & { text: string }): string[] {
  const base = baseLanguage(language);

  return replaceMath(text, () => "x")
    .split(SENTENCE_END)
    .filter((sentence) => isLong({ language: base, sentence, stage }));
}

/** A choice or a card is compared with the others beside it, so it's shorter than a sentence. */
const MAX_CHOICE_WORDS: Readonly<Record<ContentStage, number>> = { children: 12, youngTeens: 18 };
const CHARACTERS_PER_WORD = 2.5;

/** The most words a choice, a card or a label has at this age, when it has more. */
export function findChoiceLimit({ language, stage, text }: Reading & { text: string }) {
  if (!stage) {
    return null;
  }

  const limit = MAX_CHOICE_WORDS[stage];
  const isUnspaced = MAX_SENTENCE_CHARACTERS[baseLanguage(language)] !== undefined;
  const words = isUnspaced ? countCharacters(text) / CHARACTERS_PER_WORD : countWords(text);

  return words > limit ? limit : null;
}

export function practicePromptProblem(text: string, language: string): string | null {
  const prompt = text.trim();

  return !prompt ||
    /[\r\n]/u.test(prompt) ||
    countScreenCharacters(prompt) > PRACTICE_PROMPT_CHARACTERS ||
    getFirstSentence(prompt, language) !== prompt
    ? `practice: Write the prompt as one sentence starting with a verb, at most ${PRACTICE_PROMPT_CHARACTERS} characters. Move case details into visible tool fields for replay.`
    : null;
}
