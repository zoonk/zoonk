import { type LessonPlayerState, getCurrentStep } from "../lesson-player-state";
import {
  type LessonPlayerAnswer,
  type LessonStepResult,
  type PlayableLibraryStep,
} from "../lesson-player-types";
import { omitKeys } from "./records";

type Rewrites = Map<string, string>;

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
      rewrites.set(before, after);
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
    rewrites.get(text) ??
    text
      .split(" ")
      .map((word) => rewrites.get(word) ?? word)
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

/** A typed or spoken answer is the learner's own words, which keep their letters. */
function rewriteAnswer(answer: LessonPlayerAnswer, rewrites: Rewrites): LessonPlayerAnswer {
  const words = (items: string[]) => items.map((item) => rewriteText(item, rewrites));

  switch (answer.kind) {
    case "fillBlank":
      return { ...answer, userAnswers: words(answer.userAnswers) };
    case "listening":
    case "reading":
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
    case "multipleChoice":
    case "spokenAnswer":
    case "translation":
    case "typedAnswer":
      return answer;
    default:
      return answer satisfies never;
  }
}

function rewriteResult(result: LessonStepResult, rewrites: Rewrites): LessonStepResult {
  return {
    ...result,
    answerText: rewriteNullable(result.answerText, rewrites),
    correctAnswer: rewriteNullable(result.correctAnswer, rewrites),
    feedback: rewriteNullable(result.feedback, rewrites),
  };
}

function mapRecord<TValue>(
  record: Record<string, TValue>,
  map: (value: TValue) => TValue,
): Record<string, TValue> {
  return Object.fromEntries(Object.entries(record).map(([id, value]) => [id, map(value)]));
}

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

  const rewrites: Rewrites = new Map();

  changed.forEach((step) => {
    collectRewrites({ after: step, before: state.steps[step.id], rewrites });
  });

  const open = getCurrentStep(state);
  const restarts = state.phase === "playing" && open && !(open.id in state.results);
  const answers = restarts ? omitKeys(state.answers, [open.id]) : state.answers;
  const rounds = changed.map((step) => [step.id, (state.rounds[step.id] ?? 0) + 1] as const);

  return {
    ...state,
    answers: mapRecord(answers, (answer) => rewriteAnswer(answer, rewrites)),
    firstAttempts: mapRecord(state.firstAttempts, (attempt) => ({
      ...attempt,
      answer: attempt.answer && rewriteAnswer(attempt.answer, rewrites),
      result: rewriteResult(attempt.result, rewrites),
    })),
    missedTry: state.missedTry && rewriteResult(state.missedTry, rewrites),
    results: mapRecord(state.results, (result) => rewriteResult(result, rewrites)),
    rounds: { ...state.rounds, ...Object.fromEntries(rounds) },
    steps: { ...state.steps, ...Object.fromEntries(changed.map((step) => [step.id, step])) },
  };
}
