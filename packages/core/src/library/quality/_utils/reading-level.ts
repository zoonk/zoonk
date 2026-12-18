import { replaceMath } from "@zoonk/utils/math-spans";

/**
 * Lessons are read by everyone in short sentences. Today's lessons stay under these (Dec 2026, the
 * pipeline eval's 10 lessons: 99% of English sentences under 23 words, Portuguese under 26), so the
 * check sends only the outliers to the fix round. Languages that pack meaning into longer words
 * (German, Polish, Turkish, Russian) get fewer words; scripts without spaces are counted in
 * characters.
 */
const MAX_SENTENCE_WORDS: Readonly<Record<string, number>> = {
  de: 22,
  en: 25,
  es: 28,
  fr: 28,
  it: 28,
  ko: 18,
  pl: 20,
  pt: 28,
  ru: 20,
  tr: 20,
};

const DEFAULT_MAX_WORDS = 25;

const MAX_SENTENCE_CHARACTERS: Readonly<Record<string, number>> = { ja: 70, zh: 50 };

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

function isLong({ language, sentence }: { language: string; sentence: string }): boolean {
  const unquoted = sentence.replaceAll(QUOTED, "x");
  const characters = MAX_SENTENCE_CHARACTERS[language];

  return characters === undefined
    ? countWords(unquoted) > (MAX_SENTENCE_WORDS[language] ?? DEFAULT_MAX_WORDS)
    : countCharacters(unquoted) > characters;
}

export function findLongSentences({
  language,
  text,
}: {
  language: string;
  text: string;
}): string[] {
  const base = baseLanguage(language);

  return replaceMath(text, () => "x")
    .split(SENTENCE_END)
    .filter((sentence) => isLong({ language: base, sentence }));
}
