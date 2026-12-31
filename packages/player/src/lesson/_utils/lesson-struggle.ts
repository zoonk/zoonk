import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { countWords } from "@zoonk/utils/string";
import { type LessonPlayerState, getCurrentStep } from "../lesson-player-state";
import { awaitsDrawnPlay } from "./drawn-steps";
import { type ExplainingStep, isSameSkill } from "./lesson-steps";

type Miss = LessonPlayerState["misses"][number];

const MISSES_TO_STRUGGLE = 2;

const MIN_STRUGGLE_PAUSE_MS = 45_000;

const READING_WORDS_PER_MINUTE = 150;

const PAUSE_READING_FACTOR = 3;

function isSameIdea(first: Miss, last: Miss): boolean {
  return first.stepId === last.stepId || isSameSkill(first.skillId, last.skillId);
}

/**
 * Two misses in a row on one idea, right where the second one happened: on a checked answer, or on a
 * drawing still being tried.
 */
export function isStruggling(state: LessonPlayerState): boolean {
  const [first, last] = state.misses.slice(-MISSES_TO_STRUGGLE);
  const step = getCurrentStep(state);

  if (state.quickCheck || !first || !last || step?.id !== last.stepId) {
    return false;
  }

  const isSaid = state.phase === "feedback" || state.missedTry !== null;
  return (isSaid || awaitsDrawnPlay(state, step)) && isSameIdea(first, last);
}

function getReadingText(step: ExplainingStep): string {
  if (step.kind === "explanation") {
    return `${step.content.title ?? ""} ${step.content.text}`;
  }

  const { problem, result, steps } = step.content;
  return [problem, ...steps.map((item) => item.text), result].join(" ");
}

export function getStrugglePauseMs(step: ExplainingStep): number {
  const words = countWords(getReadingText(step));
  const readingMs = (words / READING_WORDS_PER_MINUTE) * MS_PER_MINUTE;

  return Math.max(MIN_STRUGGLE_PAUSE_MS, Math.round(readingMs * PAUSE_READING_FACTOR));
}
