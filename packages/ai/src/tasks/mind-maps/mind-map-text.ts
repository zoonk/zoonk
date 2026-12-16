import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";

/**
 * The share of the map's words a picture may seem to leave out before it fails. A reader of the
 * picture (the vision model) now and then skips a word or a short line it did see; a picture that
 * dropped a branch leaves out far more than this.
 */
const MAX_MISSING_SHARE = 0.04;

/**
 * Wrong words a picture may have before it's redrawn: a slip or two (a swapped letter, a word on a
 * sketch) still reads fine, while garbled or misspelled text shows many more.
 */
const MAX_UNKNOWN_WORDS = 2;

/** A number and the letters beside it are two words, so "0.2mm" reads as "0.2 mm". */
const RUN_PATTERN = /\p{N}+|[\p{L}\p{M}]+(?:'[\p{L}\p{M}]+)*/gu;
const DIGITS_PATTERN = /^\p{N}+$/u;
const KANJI_OR_KANA_PATTERN = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]$/u;

/**
 * Lowercase words with their accents, so "eletrica" never passes for "elétrica". Capitals fold by
 * the map's language, so a Turkish "BİR" is "bir" and a German "GRÖSSE" is "Größe". Japanese has
 * no spaces, so each of its runs is split into words here: a picture wraps a sentence anywhere.
 */
function createRunReader(language: string): (text: string) => string[][] {
  const locale = getSupportedLocaleFromLanguage(language);
  const segmenter = new Intl.Segmenter(locale, { granularity: "word" });

  return (text) => {
    const normalized = text
      .normalize("NFC")
      .toLocaleLowerCase(locale)
      .replaceAll("ß", "ss")
      .replaceAll(/[’‘`´]/gu, "'");

    return (normalized.match(RUN_PATTERN) ?? []).map((run) =>
      [...segmenter.segment(run)].filter((part) => part.isWordLike).map((part) => part.segment),
    );
  };
}

/**
 * Numbers alone and single letters, which a picture's sketches add or drop without harm. A single
 * kanji or kana is a word ("点", "は").
 */
function isMarkLike(word: string): boolean {
  return DIGITS_PATTERN.test(word) || (word.length <= 1 && !KANJI_OR_KANA_PATTERN.test(word));
}

type ShownWord = { run: number; word: string };

/** A word broken across lines ("eletrici-", "dade") counts as the whole word, in `pieces` by position. */
function findBrokenWords({
  expected,
  shown,
}: {
  expected: ReadonlySet<string>;
  shown: readonly ShownWord[];
}): { pieces: Set<number>; words: Set<string> } {
  const longest = Math.max(0, ...Array.from(expected, (word) => word.length));
  const pieces = new Set<number>();
  const words = new Set<string>();

  for (const [start, first] of shown.entries()) {
    let word = first.word;

    for (let end = start + 1; end < shown.length && word.length < longest; end += 1) {
      word += shown[end]?.word ?? "";

      if (expected.has(word)) {
        words.add(word);
        shown.slice(start, end + 1).forEach((_, offset) => pieces.add(start + offset));
      }
    }
  }

  return { pieces, words };
}

/** One wrong character splits a Japanese word into several, so wrong words side by side in a run are one. */
function findUnknownWords({
  expected,
  pieces,
  shown,
}: {
  expected: ReadonlySet<string>;
  pieces: ReadonlySet<number>;
  shown: readonly ShownWord[];
}): string[] {
  const wrong = shown.map(
    ({ word }, index) => !expected.has(word) && !pieces.has(index) && !isMarkLike(word),
  );

  const stretches: string[] = [];

  for (const [index, { run, word }] of shown.entries()) {
    const continues = wrong[index - 1] && shown[index - 1]?.run === run;

    if (wrong[index] && continues) {
      stretches[stretches.length - 1] += word;
    } else if (wrong[index]) {
      stretches.push(word);
    }
  }

  return [...new Set(stretches)];
}

export type MindMapTextComparison = { missing: string[]; unknown: string[]; passed: boolean };

export function compareMindMapText({
  expected,
  language,
  transcript,
}: {
  expected: readonly string[];
  language: string;
  transcript: readonly string[];
}): MindMapTextComparison {
  const toRuns = createRunReader(language);
  const expectedWords = new Set(expected.flatMap((text) => toRuns(text).flat()));

  const shown = transcript
    .flatMap((text) => toRuns(text))
    .flatMap((words, run) => words.map((word) => ({ run, word })));

  const shownSet = new Set(shown.map(({ word }) => word));
  const broken = findBrokenWords({ expected: expectedWords, shown });
  const unknown = findUnknownWords({ expected: expectedWords, pieces: broken.pieces, shown });

  const missing = [...expectedWords].filter(
    (word) => !isMarkLike(word) && !shownSet.has(word) && !broken.words.has(word),
  );

  const wordCount = [...expectedWords].filter((word) => !isMarkLike(word)).length;
  const missingShare = wordCount === 0 ? 0 : missing.length / wordCount;

  return {
    missing,
    passed: unknown.length <= MAX_UNKNOWN_WORDS && missingShare <= MAX_MISSING_SHARE,
    unknown,
  };
}
