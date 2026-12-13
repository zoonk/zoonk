import { OPTION_CHARACTERS, SCREEN_CHARACTERS } from "@zoonk/ai/tasks/_utils/screen-length";
import { isJsonObject } from "@zoonk/utils/json";
import { segmentWords } from "@zoonk/utils/string";

const LENGTH_HEADROOM = 1.25;
const MAX_SETUP_LENGTH = Math.ceil(SCREEN_CHARACTERS * LENGTH_HEADROOM);
const MAX_OPTION_LENGTH = Math.ceil(OPTION_CHARACTERS * LENGTH_HEADROOM);
/** The whole screen: a setup at its target and a usual set of options at theirs. */
const USUAL_OPTION_COUNT = 4;
const MAX_TOTAL_LENGTH = SCREEN_CHARACTERS + USUAL_OPTION_COUNT * OPTION_CHARACTERS;

/** The right option reads as the answer when it runs this much longer than every wrong one. */
const LONE_LONG_RATIO = 1.4;
const LONE_LONG_MIN_GAP = 15;

/** Options this long that share most of their words are one sentence copied with a detail changed. */
const COPIED_OPTION_LENGTH = OPTION_CHARACTERS;
const COPIED_WORD_SHARE = 0.75;

const GRAPHEMES = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function countGraphemes(text: unknown): number {
  return typeof text === "string" ? [...GRAPHEMES.segment(text)].length : 0;
}

function readOptions(content: unknown): { isCorrect: boolean; text: string }[] {
  if (!isJsonObject(content) || !Array.isArray(content.options)) {
    return [];
  }

  return content.options.flatMap((option) =>
    isJsonObject(option) && typeof option.text === "string"
      ? [{ isCorrect: option.isCorrect === true, text: option.text }]
      : [],
  );
}

function measureQuestion(
  content: Record<string, unknown>,
  count: (text: unknown) => number,
): boolean {
  const setup = count(content.context) + count(content.question) + count(content.statement);
  const options = readOptions(content).map((option) => count(option.text));
  const total = options.reduce((sum, length) => sum + length, setup);

  return (
    setup > 0 &&
    setup <= MAX_SETUP_LENGTH &&
    total <= MAX_TOTAL_LENGTH &&
    options.every((length) => length <= MAX_OPTION_LENGTH)
  );
}

function countCodeUnits(text: unknown): number {
  return typeof text === "string" ? text.length : 0;
}

/**
 * A question read at a glance: a short setup and options of a word, a phrase or a short sentence.
 * A text never holds more graphemes than code units, so one short enough by its code units is
 * short enough without splitting it into graphemes.
 */
export function isLightQuestion(content: unknown): boolean {
  return (
    isJsonObject(content) &&
    (measureQuestion(content, countCodeUnits) || measureQuestion(content, countGraphemes))
  );
}

function isLoneLongAnswer(options: readonly { isCorrect: boolean; text: string }[]): boolean {
  const right = options.filter((option) => option.isCorrect);
  const wrong = options.filter((option) => !option.isCorrect);

  if (right.length !== 1 || wrong.length < 2) {
    return false;
  }

  const answer = countGraphemes(right[0]?.text);
  const longestWrong = Math.max(...wrong.map((option) => countGraphemes(option.text)));

  return answer > longestWrong * LONE_LONG_RATIO && answer - longestWrong > LONE_LONG_MIN_GAP;
}

function sharedWordShare(a: string, b: string): number {
  const left = new Set(segmentWords(a.toLowerCase()));
  const right = new Set(segmentWords(b.toLowerCase()));
  const shared = [...left].filter((word) => right.has(word)).length;

  return shared / Math.max(left.size, right.size, 1);
}

function isCopiedSentence(options: readonly { text: string }[]): boolean {
  const long = options.filter((option) => countGraphemes(option.text) >= COPIED_OPTION_LENGTH);

  if (long.length < 3) {
    return false;
  }

  const pairs = long.flatMap((option, index) =>
    long.slice(index + 1).map((other) => sharedWordShare(option.text, other.text)),
  );

  return pairs.filter((share) => share >= COPIED_WORD_SHARE).length * 2 >= pairs.length;
}

/**
 * What gives a choice question's answer away by its form, and, for one written for learning, what
 * makes it read like a test: in words for a reviewer.
 */
export function findReadingTells({
  content,
  forLearning,
}: {
  content: unknown;
  forLearning: boolean;
}): string[] {
  const options = readOptions(content);
  const fixedOrder = isJsonObject(content) && content.fixedOrder === true;

  return [
    ...(!fixedOrder && isLoneLongAnswer(options) ? ["The right option is the only long one."] : []),
    ...(forLearning && !isLightQuestion(content) ? ["It takes more than a glance to read."] : []),
    ...(forLearning && isCopiedSentence(options)
      ? ["The options repeat one long sentence with a detail changed."]
      : []),
  ];
}
