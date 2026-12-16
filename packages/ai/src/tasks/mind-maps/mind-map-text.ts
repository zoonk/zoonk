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

const RUN_PATTERN = /[\p{L}\p{M}\p{N}]+(?:'[\p{L}\p{M}]+)*/gu;
const DIGITS_PATTERN = /^\p{N}+$/u;
const NUMBER_OR_LETTERS_PATTERN = /\p{N}+|\P{N}+/gu;
const KANJI_OR_KANA_PATTERN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

type Run = string[];

/**
 * Lowercase words with their accents, so "eletrica" never passes for "elétrica". Capitals fold by
 * the map's language, so a Turkish "BİR" is "bir". Japanese has no spaces, so a run of it is split
 * into words here: a picture wraps a sentence anywhere.
 */
function createRunReader(language: string): (text: string) => Run[] {
  const locale = getSupportedLocaleFromLanguage(language);
  const segmenter = new Intl.Segmenter(locale, { granularity: "word" });

  return (text) => {
    const normalized = text
      .normalize("NFC")
      .toLocaleLowerCase(locale)
      .replaceAll(/[’‘`´]/gu, "'");

    return (normalized.match(RUN_PATTERN) ?? []).map((run) =>
      KANJI_OR_KANA_PATTERN.test(run)
        ? [...segmenter.segment(run)].filter((part) => part.isWordLike).map((part) => part.segment)
        : [run],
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

/**
 * A shown word in the outline's spelling when only its capitals or spacing differ: German capitals
 * write "Größe" as "GRÖSSE", and "0.2mm" is "0.2 mm".
 */
function createSpeller(expected: ReadonlySet<string>): (word: string) => string[] {
  const capitals = new Map(
    [...expected]
      .filter((word) => word.includes("ß"))
      .map((word) => [word.replaceAll("ß", "ss"), word]),
  );

  return (word) => {
    if (expected.has(word)) {
      return [word];
    }

    const parts = word.match(NUMBER_OR_LETTERS_PATTERN) ?? [];
    return parts.every((part) => expected.has(part)) ? parts : [capitals.get(word) ?? word];
  };
}

/**
 * A word broken across lines ("eletrici-", "dade") counts as the whole word: runs side by side
 * that read as the outline's words once joined are right, whatever each piece looked like alone.
 */
function findBrokenRuns({
  expected,
  longest,
  read,
  runs,
}: {
  expected: ReadonlySet<string>;
  /** The outline's longest run, which no broken run outgrows. */
  longest: number;
  read: (text: string) => Run[];
  runs: readonly Run[];
}): { rejoined: Set<string>; runs: Set<number> } {
  const rejoined = new Set<string>();
  const broken = new Set<number>();

  for (const [start, first] of runs.entries()) {
    let text = first.join("");

    for (let end = start + 1; end < runs.length; end += 1) {
      text += runs[end]?.join("") ?? "";

      if (text.length > longest) {
        break;
      }

      const words = read(text).flat();

      if (words.every((word) => expected.has(word))) {
        words.forEach((word) => rejoined.add(word));
        runs.slice(start, end + 1).forEach((_, offset) => broken.add(start + offset));
      }
    }
  }

  return { rejoined, runs: broken };
}

/** One wrong character splits a Japanese word into several, so wrong words side by side in a run are one. */
function findUnknownWords({
  expected,
  run,
}: {
  expected: ReadonlySet<string>;
  run: Run;
}): string[] {
  return run
    .map((word) => (expected.has(word) || isMarkLike(word) ? " " : word))
    .join("")
    .split(" ")
    .filter(Boolean);
}

export type MindMapTextComparison = { missing: string[]; unknown: string[]; passed: boolean };

export function compareMindMapText({
  allowedWords = [],
  expected,
  language,
  transcript,
}: {
  allowedWords?: readonly string[];
  expected: readonly string[];
  language: string;
  transcript: readonly string[];
}): MindMapTextComparison {
  const toRuns = createRunReader(language);
  const allowed = new Set(allowedWords.flatMap((text) => toRuns(text).flat()));
  const expectedRuns = expected.flatMap((text) => toRuns(text));
  const expectedWords = new Set(expectedRuns.flat());
  const longest = Math.max(0, ...expectedRuns.map((run) => run.join("").length));
  const spell = createSpeller(expectedWords);
  const read = (text: string) => toRuns(text).map((run) => run.flatMap((word) => spell(word)));
  const runs = transcript.flatMap((text) => read(text));
  const broken = findBrokenRuns({ expected: expectedWords, longest, read, runs });
  const shown = new Set([...runs.flat(), ...broken.rejoined]);

  const unknown = [
    ...new Set(
      runs.flatMap((run, index) =>
        broken.runs.has(index) ? [] : findUnknownWords({ expected: expectedWords, run }),
      ),
    ),
  ].filter((word) => !allowed.has(word));

  const missing = [...expectedWords].filter((word) => !isMarkLike(word) && !shown.has(word));
  const wordCount = [...expectedWords].filter((word) => !isMarkLike(word)).length;
  const missingShare = wordCount === 0 ? 0 : missing.length / wordCount;

  return {
    missing,
    passed: unknown.length <= MAX_UNKNOWN_WORDS && missingShare <= MAX_MISSING_SHARE,
    unknown,
  };
}
