import { type LessonPlayerState, getCurrentStep } from "../lesson-player-state";
import {
  type LessonPlayerAnswer,
  type LessonStepResult,
  type PlayableLibraryStep,
  type SpokenAnswerHeard,
} from "../lesson-player-types";
import { omitKeys } from "./records";

/**
 * The texts the screens wrote again, whole, and each word of them. Words are only for the lesson's
 * own words in feedback: a learner-language line keeps "to" or "a" even where Serbian has them.
 */
type Rewrites = { texts: Map<string, string>; words: Map<string, string> };

const WORD_EDGES = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

function bareWord(word: string): string {
  return word.replaceAll(WORD_EDGES, "");
}

/** A text written again letter for letter keeps its words in place. */
function collectWordRewrites(before: string, after: string, words: Map<string, string>): void {
  const beforeWords = before.split(" ");
  const afterWords = after.split(" ");

  if (beforeWords.length !== afterWords.length) {
    return;
  }

  beforeWords.forEach((word, index) => {
    const bare = bareWord(word);
    const rewritten = bareWord(afterWords[index] ?? word);

    if (bare && bare !== rewritten && !words.has(bare)) {
      words.set(bare, rewritten);
    }
  });
}

/** Each text of `before` that reads differently at the same place in `after`. */
function collectRewrites({
  after,
  before,
  rewrites,
}: {
  after: unknown;
  before: unknown;
  rewrites: Rewrites;
}): void {
  if (typeof before === "string" && typeof after === "string") {
    if (before !== after) {
      rewrites.texts.set(before, after);
      collectWordRewrites(before, after, rewrites.words);
    }

    return;
  }

  if (typeof before !== "object" || typeof after !== "object" || !before || !after) {
    return;
  }

  const next: Record<string, unknown> = { ...after };

  Object.entries(before).forEach(([key, value]) => {
    collectRewrites({ after: next[key], before: value, rewrites });
  });
}

/** A text the screens wrote, whole or word by word (a word bank's answer joins its tiles). */
function rewriteText(text: string, rewrites: Rewrites): string {
  return (
    rewrites.texts.get(text) ??
    text
      .split(" ")
      .map((word) => rewrites.texts.get(word) ?? word)
      .join(" ")
  );
}

/** The lesson's own words quoted in feedback (a correction's right words, a word to practice). */
function rewriteLessonWords(text: string, rewrites: Rewrites): string {
  return (
    rewrites.texts.get(text) ??
    text
      .split(" ")
      .map((word) => {
        const bare = bareWord(word);
        const rewritten = rewrites.words.get(bare);
        return rewritten && bare ? word.replace(bare, rewritten) : word;
      })
      .join(" ")
  );
}

function rewriteNullable(text: string | null, rewrites: Rewrites): string | null {
  return text === null ? null : rewriteText(text, rewrites);
}

/** An activity's answer holds the tiles it picked (a pattern table's ending), wherever they sit in it. */
function rewriteValue(value: unknown, rewrites: Rewrites): unknown {
  if (typeof value === "string") {
    return rewriteText(value, rewrites);
  }

  if (Array.isArray(value)) {
    return value.map((item) => rewriteValue(item, rewrites));
  }

  return typeof value === "object" && value !== null
    ? Object.fromEntries(
        Object.entries(value).map(([key, item]) => [key, rewriteValue(item, rewrites)]),
      )
    : value;
}

/**
 * A typed or spoken answer is the learner's own words, which keep their letters, and a listening
 * answer arranges the translation's tiles, in the learner's language.
 */
function rewriteAnswer(answer: LessonPlayerAnswer, rewrites: Rewrites): LessonPlayerAnswer {
  const words = (items: string[]) => items.map((item) => rewriteText(item, rewrites));

  switch (answer.kind) {
    case "fillBlank":
      return { ...answer, userAnswers: words(answer.userAnswers) };
    case "reading":
    case "reply":
      return { ...answer, arrangedWords: words(answer.arrangedWords) };
    case "matchColumns":
      return {
        ...answer,
        userPairs: answer.userPairs.map((pair) => ({
          left: rewriteText(pair.left, rewrites),
          right: rewriteText(pair.right, rewrites),
        })),
      };
    case "activity":
      return {
        ...answer,
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the walk keeps the answer's shape and only rewrites strings.
        answer: rewriteValue(answer.answer, rewrites) as typeof answer.answer,
      };
    case "challenge":
    case "check":
    case "hook":
    case "listening":
    case "simulation":
    case "multipleChoice":
    case "spokenAnswer":
    case "translation":
    case "typedAnswer":
      return answer;
    default:
      return answer satisfies never;
  }
}

/** What we heard keeps its letters; the sentence's words and the ones to practice are the lesson's. */
function rewriteHeard(
  heard: SpokenAnswerHeard | null,
  rewrites: Rewrites,
): SpokenAnswerHeard | null {
  if (!heard) {
    return null;
  }

  return {
    ...heard,
    words: heard.words.map((word) => ({ ...word, text: rewriteLessonWords(word.text, rewrites) })),
    wordsToPractice: heard.wordsToPractice.map((word) => ({
      ...word,
      text: rewriteLessonWords(word.text, rewrites),
    })),
  };
}

/** The learner's own words in a correction keep their letters; the right ones are the lesson's. */
function rewriteResult(result: LessonStepResult, rewrites: Rewrites): LessonStepResult {
  return {
    ...result,
    answerText: rewriteNullable(result.answerText, rewrites),
    correctAnswer: rewriteNullable(result.correctAnswer, rewrites),
    corrections: result.corrections.map((correction) => ({
      ...correction,
      right: rewriteLessonWords(correction.right, rewrites),
    })),
    feedback: rewriteNullable(result.feedback, rewrites),
    heard: rewriteHeard(result.heard, rewrites),
  };
}

function mapRecord<TValue>(
  record: Record<string, TValue>,
  map: (value: TValue, id: string) => TValue,
): Record<string, TValue> {
  return Object.fromEntries(Object.entries(record).map(([id, value]) => [id, map(value, id)]));
}

const NO_REWRITES: Rewrites = { texts: new Map(), words: new Map() };

/**
 * The same screens written again, such as in another script: finished screens keep their answers,
 * written the new way, and the open one starts clean.
 */
export function rewriteSteps(
  state: LessonPlayerState,
  steps: readonly PlayableLibraryStep[],
): LessonPlayerState {
  const changed = steps.filter((step) => {
    const shown = state.steps[step.id];
    return shown !== undefined && JSON.stringify(shown) !== JSON.stringify(step);
  });

  if (changed.length === 0) {
    return state;
  }

  // Each screen's answer is written again from that screen's own texts alone, so a word another
  // screen rewrites ("а" for "a") never reaches text in the learner's language.
  const rewritesByStep = new Map(
    changed.map((step) => {
      const rewrites: Rewrites = { texts: new Map(), words: new Map() };
      collectRewrites({ after: step, before: state.steps[step.id], rewrites });
      return [step.id, rewrites] as const;
    }),
  );

  const rewritesOf = (id: string | undefined) => (id && rewritesByStep.get(id)) || NO_REWRITES;

  const open = getCurrentStep(state);
  const restarts = state.phase === "playing" && open && !(open.id in state.results);
  const answers = restarts ? omitKeys(state.answers, [open.id]) : state.answers;
  const rounds = changed.map((step) => [step.id, (state.rounds[step.id] ?? 0) + 1] as const);

  return {
    ...state,
    answers: mapRecord(answers, (answer, id) => rewriteAnswer(answer, rewritesOf(id))),
    firstAttempts: mapRecord(state.firstAttempts, (attempt, id) => ({
      ...attempt,
      answer: attempt.answer && rewriteAnswer(attempt.answer, rewritesOf(id)),
      result: rewriteResult(attempt.result, rewritesOf(id)),
    })),
    missedTry: state.missedTry && rewriteResult(state.missedTry, rewritesOf(open?.id)),
    results: mapRecord(state.results, (result, id) => rewriteResult(result, rewritesOf(id))),
    rounds: { ...state.rounds, ...Object.fromEntries(rounds) },
    steps: { ...state.steps, ...Object.fromEntries(changed.map((step) => [step.id, step])) },
  };
}
