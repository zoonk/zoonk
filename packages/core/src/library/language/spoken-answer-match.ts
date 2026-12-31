import { answerWordSpans, normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { inReadingScript } from "@zoonk/utils/reading-script";
import { countWords } from "@zoonk/utils/string";
import {
  expandContractions,
  isSameSpokenWord,
  isSameWordOrNumber,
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
  /** Every word of the line and no other, since one more can be the "not" that turns it around. */
  isCorrect: boolean;
  normalizedHeard: string;
};

// Below the startup at which Safari with AirPods clips the opening.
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

/** Transcribers and learners write a language of two scripts in either one. */
function toComparableScript({ language, text }: { language: string; text: string }): string {
  return CHINESE_SCRIPT_LANGUAGES.has(getBaseLanguage(language))
    ? toSimplifiedChinese(text)
    : inReadingScript({ language, script: "Latn", text });
}

function splitSpelledOut(token: string): string[] {
  const parts = token.split("-");

  const isSpelledOut =
    parts.length > 1 &&
    (parts.every((part) => LONE_LETTER.test(part)) ||
      parts.every((part) => DIGIT_GROUP.test(part)));

  return isSpelledOut ? parts : [token];
}

type Token = { value: string; start: number; end: number };

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function sourceOffsets({ normalized, original }: { normalized: string; original: string }) {
  if (original === normalized) {
    return (offset: number) => offset;
  }

  const offsets = Array.from(graphemes.segment(original), ({ index }) => index);

  const positions = new Map(
    Array.from(graphemes.segment(normalized), ({ index }, i) => [index, offsets[i]] as const),
  );

  return (offset: number) => positions.get(offset) ?? original.length;
}

function wordTokens({
  language,
  normalized,
  original,
  start,
}: {
  language: string;
  normalized: string;
  original: string;
  start: number;
}): Token[] {
  const segmenter = getUnspacedSegmenter(language);

  if (segmenter) {
    const source = sourceOffsets({ normalized, original });

    return [...segmenter.segment(normalized)]
      .filter((segment) => segment.isWordLike)
      .map(({ index, segment }) => ({
        end: start + source(index + segment.length),
        start: start + source(index),
        value: segment,
      }));
  }

  const expanded = expandContractions({ language, text: normalized });

  const parts = expanded
    .split(" ")
    .filter(Boolean)
    .flatMap((token) => splitSpelledOut(token));

  if (parts.length > 1 && expanded === normalized) {
    return Array.from(original.matchAll(/[^-]+/gu), (match, index) => ({
      end: start + match.index + match[0].length,
      start: start + match.index,
      value: parts[index] ?? "",
    }));
  }

  return parts.map((value) => ({ end: start + original.length, start, value }));
}

type TranscriptPart = { language: string; text: string; offset?: number };

function toTokens({ language, text, offset = 0 }: TranscriptPart): Token[] {
  const normalized = normalizeTypedAnswer(
    toComparableScript({ language, text }),
    getBaseLanguage(language),
  ).split(" ");

  const spans = answerWordSpans(text);

  return normalized.flatMap((word, index) => {
    const { start, end } = spans[index] ?? { end: text.length, start: 0 };

    return wordTokens({
      language,
      normalized: word,
      original: text.slice(start, end),
      start: offset + start,
    });
  });
}

type ExpectedWord = { text: string; tokens: readonly Token[] };

function toWords({ language, text, offset = 0 }: TranscriptPart): ExpectedWord[] {
  return Array.from(text.matchAll(/\S+/gu), (match) => ({
    text: match[0],
    tokens: toTokens({ language, offset: offset + match.index, text: match[0] }),
  })).filter((word) => word.tokens.length > 0);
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
    toTokens: (part) => toTokens({ language, text: part }).map((token) => token.value),
  });

  const preceding = (index: number, end: number) => {
    const offset = addresses[index - 1]?.end ?? 0;
    return toWords({ language, offset, text: text.slice(offset, end) });
  };

  const words = addresses.flatMap(({ address, start, end, token }, index) => [
    ...preceding(index, start),
    { text: address, tokens: [{ end, start, value: token }] },
  ]);

  return [...words, ...preceding(addresses.length, text.length)];
}

type TokenOutcome = { heardIndex: number | null; matched: boolean };

function getTokenOutcomes({
  expected,
  heard,
  numbersAgree,
}: {
  expected: readonly string[];
  heard: readonly string[];
  numbersAgree: boolean;
}): TokenOutcome[] {
  const outcomes = new Map<number, TokenOutcome>();
  let heardIndex = 0;

  const isSameWord = numbersAgree ? isSameWordOrNumber : isSameSpokenWord;

  const steps = alignWords({ expected, heard, isSameWord, substitutes: !numbersAgree });

  for (const step of steps) {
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
  transcript,
  word,
}: {
  heardTokens: readonly Token[];
  outcomes: readonly TokenOutcome[];
  transcript: string;
  word: ExpectedWord;
}): SpokenWordResult {
  if (outcomes.every((outcome) => outcome.matched)) {
    return { heard: null, status: "correct", text: word.text };
  }

  const aligned = outcomes
    .map(({ heardIndex }) => (heardIndex === null ? undefined : heardTokens[heardIndex]))
    .filter((token) => token !== undefined);

  const first = aligned[0];
  const last = aligned.at(-1);

  if (!first || !last) {
    return { heard: null, status: "missed", text: word.text };
  }

  const heard = transcript.slice(first.start, last.end);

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
  numbersAgree = false,
}: {
  expected: string;
  heard: string;
  language: string;
  numbersAgree?: boolean;
}) {
  const matchEmail =
    getBaseLanguage(language) === "en" && (expected.includes("@") || heard.includes("@"));

  const expectedWords = matchEmail
    ? toEmailWords({ language, text: expected })
    : toWords({ language, text: expected });

  const heardTokens = matchEmail
    ? toEmailWords({ language, reference: expected, text: heard }).flatMap((word) => word.tokens)
    : toTokens({ language, text: heard });

  const heardValues = heardTokens.map((token) => token.value);

  const outcomes = getTokenOutcomes({
    expected: expectedWords.flatMap((word) => word.tokens).map((token) => token.value),
    heard: heardValues,
    numbersAgree,
  });

  const placed = new Set(outcomes.flatMap(({ heardIndex }) => heardIndex ?? []));

  return {
    addsWords: placed.size < heardTokens.length,
    expectedWords,
    heardTokens,
    heardValues,
    outcomes,
  };
}

export function withWords(words: SpokenWordResult[], normalizedHeard: string): SpokenAnswerMatch {
  const correct = words.filter((word) => word.status === "correct").length;

  return {
    isCorrect: words.length > 0 && correct === words.length,
    normalizedHeard,
    score: words.length === 0 ? 0 : correct / words.length,
    words,
  };
}

export function saysEveryWord({ words }: Pick<SpokenAnswerMatch, "words">): boolean {
  return words.length > 0 && words.every((word) => word.status === "correct");
}

/** `numbersAgree`: its digits are known to say the line's numbers. */
export function matchSpokenAnswer(input: {
  expected: string;
  heard: string;
  language: string;
  numbersAgree?: boolean;
}): SpokenAnswerMatch {
  const { heard, language } = input;
  const { addsWords, expectedWords, heardTokens, heardValues, outcomes } = alignTokens(input);

  const offsets = getTokenOffsets(expectedWords);
  const separator = getUnspacedSegmenter(language) ? "" : " ";

  const words = expectedWords.map((word, index) => {
    const offset = offsets[index] ?? 0;

    return toWordResult({
      heardTokens,
      outcomes: outcomes.slice(offset, offset + word.tokens.length),
      transcript: heard,
      word,
    });
  });

  const match = withWords(words, joinContractions(heardValues.join(separator)));
  return { ...match, isCorrect: match.isCorrect && !addsWords };
}

/**
 * A sentence to say aloud has two or more words as the learner reads them ("can't" is one), since a
 * lone word gives a listener nothing to go on.
 */
export function isSentenceToSay(text: string): boolean {
  return countWords(text) > 1;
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
