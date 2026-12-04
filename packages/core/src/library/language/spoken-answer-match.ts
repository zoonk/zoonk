import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { getBaseLanguage } from "@zoonk/utils/languages";
import {
  expandContractions,
  isSameSpokenWord,
  joinContractions,
} from "./_utils/english-contractions";
import { toSimplifiedChinese } from "./_utils/simplified-chinese";
import { getSpokenEmailSpans } from "./_utils/spoken-email";
import { alignWords } from "./_utils/word-alignment";

type SpokenWordStatus = "correct" | "different" | "missed";

export type SpokenWordResult = { text: string; status: SpokenWordStatus; heard: string | null };

export type SpokenAnswerMatch = {
  words: SpokenWordResult[];
  score: number;
  isCorrect: boolean;
  normalizedHeard: string;
};

const MAX_WORDS_TO_EXPLAIN = 2;
// Keep the threshold below the 450 ms startup observed when Safari with AirPods clipped the opening.
const MISSED_START_MIN_MIC_STARTUP_MS = 400;
// A quick word like "a" takes about this long to say, which bounds how many words a late start can hide.
const SHORTEST_WORD_MS = 200;
const LONE_LETTER = /^\p{L}\p{M}*$/u;
const DIGIT_GROUP = /^\p{Nd}+$/u;

const CHINESE_SCRIPT_LANGUAGES: ReadonlySet<string> = new Set(["yue", "zh"]);

const UNSPACED_LANGUAGE_SEGMENTERS: Readonly<Record<string, Intl.Segmenter>> = {
  ja: new Intl.Segmenter("ja", { granularity: "word" }),
  yue: new Intl.Segmenter("yue", { granularity: "word" }),
  zh: new Intl.Segmenter("zh", { granularity: "word" }),
};

function getUnspacedSegmenter(language: string): Intl.Segmenter | undefined {
  return UNSPACED_LANGUAGE_SEGMENTERS[getBaseLanguage(language)];
}

function toComparableScript({ language, text }: { language: string; text: string }): string {
  return CHINESE_SCRIPT_LANGUAGES.has(getBaseLanguage(language)) ? toSimplifiedChinese(text) : text;
}

function isLoneLetter(token: string): boolean {
  return LONE_LETTER.test(token);
}

function splitSpelledOut(token: string): string[] {
  const parts = token.split("-");

  const isSpelledOut =
    parts.length > 1 &&
    (parts.every((part) => isLoneLetter(part)) || parts.every((part) => DIGIT_GROUP.test(part)));

  return isSpelledOut ? parts : [token];
}

function toTokens({ language, text }: { language: string; text: string }): string[] {
  const normalized = expandContractions({
    language,
    text: normalizeTypedAnswer(toComparableScript({ language, text }), getBaseLanguage(language)),
  });

  const segmenter = getUnspacedSegmenter(language);

  if (segmenter) {
    return [...segmenter.segment(normalized)]
      .filter((segment) => segment.isWordLike)
      .map((segment) => segment.segment);
  }

  return normalized
    .split(" ")
    .filter(Boolean)
    .flatMap((token) => splitSpelledOut(token));
}

function getTokenSeparator(language: string): string {
  return getUnspacedSegmenter(language) ? "" : " ";
}

type ExpectedWord = { text: string; tokens: readonly string[] };

function toWords({ language, text }: { language: string; text: string }): ExpectedWord[] {
  return text
    .split(/\s+/u)
    .map((word) => ({ text: word, tokens: toTokens({ language, text: word }) }))
    .filter((word) => word.tokens.length > 0);
}

function toEmailWords({
  language,
  reference,
  text,
}: {
  language: string;
  reference?: string;
  text: string;
}): ExpectedWord[] {
  const addresses = getSpokenEmailSpans({
    reference,
    text,
    toTokens: (part) => toTokens({ language, text: part }),
  });

  const words = addresses.flatMap(({ address, start, token }, index) => [
    ...toWords({ language, text: text.slice(addresses[index - 1]?.end ?? 0, start) }),
    { text: address, tokens: [token] },
  ]);

  return [...words, ...toWords({ language, text: text.slice(addresses.at(-1)?.end ?? 0) })];
}

type TokenOutcome = { heardIndex: number | null; matched: boolean };

function getTokenOutcomes({
  expected,
  heard,
}: {
  expected: readonly string[];
  heard: readonly string[];
}): TokenOutcome[] {
  const outcomes = new Map<number, TokenOutcome>();
  let heardIndex = 0;

  for (const step of alignWords({ expected, heard, isSameWord: isSameSpokenWord })) {
    if (step.kind === "match") {
      outcomes.set(step.expected, { heardIndex, matched: true });
      heardIndex += 1;
    } else if (step.kind === "substitute") {
      outcomes.set(step.expected, { heardIndex: step.heard, matched: false });
      heardIndex = step.heard + 1;
    } else if (step.kind === "insert") {
      heardIndex = step.heard + 1;
    } else {
      outcomes.set(step.expected, { heardIndex: null, matched: false });
    }
  }

  return expected.map((_, index) => outcomes.get(index) ?? { heardIndex: null, matched: false });
}

function toWordResult({
  heardTokens,
  outcomes,
  separator,
  word,
}: {
  heardTokens: readonly string[];
  outcomes: readonly TokenOutcome[];
  separator: string;
  word: ExpectedWord;
}): SpokenWordResult {
  if (outcomes.every((outcome) => outcome.matched)) {
    return { heard: null, status: "correct", text: word.text };
  }

  const heardIndexes = outcomes.flatMap((outcome) =>
    outcome.heardIndex === null ? [] : [outcome.heardIndex],
  );

  if (heardIndexes.length === 0) {
    return { heard: null, status: "missed", text: word.text };
  }

  const heard = joinContractions(
    heardTokens.slice(Math.min(...heardIndexes), Math.max(...heardIndexes) + 1).join(separator),
  );

  return { heard, status: "different", text: word.text };
}

function getTokenOffsets(words: readonly ExpectedWord[]): number[] {
  return words.map((_, index) =>
    words.slice(0, index).reduce((total, word) => total + word.tokens.length, 0),
  );
}

function alignTokens({
  expected,
  heard,
  language,
}: {
  expected: string;
  heard: string;
  language: string;
}) {
  const matchEmail =
    getBaseLanguage(language) === "en" && (expected.includes("@") || heard.includes("@"));

  const expectedWords = matchEmail
    ? toEmailWords({ language, text: expected })
    : toWords({ language, text: expected });

  const heardTokens = matchEmail
    ? toEmailWords({ language, reference: expected, text: heard }).flatMap((word) => word.tokens)
    : toTokens({ language, text: heard });

  const outcomes = getTokenOutcomes({
    expected: expectedWords.flatMap((word) => word.tokens),
    heard: heardTokens,
  });

  return { expectedWords, heardTokens, outcomes };
}

export function matchSpokenAnswer({
  expected,
  heard,
  language,
}: {
  expected: string;
  heard: string;
  language: string;
}): SpokenAnswerMatch {
  const { expectedWords, heardTokens, outcomes } = alignTokens({ expected, heard, language });
  const offsets = getTokenOffsets(expectedWords);
  const separator = getTokenSeparator(language);

  const words = expectedWords.map((word, index) => {
    const offset = offsets[index] ?? 0;

    return toWordResult({
      heardTokens,
      outcomes: outcomes.slice(offset, offset + word.tokens.length),
      separator,
      word,
    });
  });

  const correctCount = words.filter((word) => word.status === "correct").length;

  return {
    isCorrect: words.length > 0 && correctCount === words.length,
    normalizedHeard: joinContractions(heardTokens.join(separator)),
    score: words.length === 0 ? 0 : correctCount / words.length,
    words,
  };
}

const HAS_LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

/**
 * A sentence to say aloud has two or more words as the learner reads them ("can't" is one), since a
 * lone word gives a listener nothing to go on. Chinese and Japanese are split into words by meaning.
 */
export function isSentenceToSay({ language, text }: { language: string; text: string }): boolean {
  const segmenter = getUnspacedSegmenter(language);

  const words = segmenter
    ? [...segmenter.segment(text)].filter((segment) => segment.isWordLike)
    : text.split(/\s+/u).filter((word) => HAS_LETTER_OR_DIGIT.test(word));

  return words.length > 1;
}

export function pickWordsToExplain(words: readonly SpokenWordResult[]): SpokenWordResult[] {
  const different = words.filter((word) => word.status === "different");
  const missed = words.filter((word) => word.status === "missed");

  return [...different, ...missed].slice(0, MAX_WORDS_TO_EXPLAIN);
}

/**
 * Whether the take lost only its opening to a slow microphone start: the words heard all match the
 * sentence's end, and no more of it is missing than the startup could hide. It's judged on the
 * transcript's tokens, so an unspaced sentence (Chinese, Japanese) isn't one all-or-nothing word.
 */
export function hasMissedStart({
  expected,
  heard,
  language,
  micStartupMs,
}: {
  expected: string;
  heard: string;
  language: string;
  micStartupMs?: number;
}): boolean {
  if (micStartupMs === undefined || micStartupMs < MISSED_START_MIN_MIC_STARTUP_MS) {
    return false;
  }

  const matched = alignTokens({ expected, heard, language }).outcomes.map(
    (outcome) => outcome.matched,
  );

  const firstHeard = matched.indexOf(true);
  const lost = firstHeard === -1 ? matched.length : firstHeard;

  return (
    lost > 0 &&
    lost <= Math.floor(micStartupMs / SHORTEST_WORD_MS) &&
    matched.slice(lost).every(Boolean)
  );
}
