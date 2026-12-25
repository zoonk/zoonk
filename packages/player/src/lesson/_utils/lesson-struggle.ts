import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { countWords } from "@zoonk/utils/string";
import { type LessonPlayerState, getCurrentStep } from "../lesson-player-state";
import { type ExplainingStep, isExplaining, isSameSkill } from "./lesson-steps";

type Miss = LessonPlayerState["misses"][number];

const MISSES_TO_STRUGGLE = 2;

const MIN_STRUGGLE_PAUSE_MS = 45_000;

const READING_WORDS_PER_MINUTE = 150;

const PAUSE_READING_FACTOR = 3;

function isSameIdea(first: Miss, last: Miss): boolean {
  return first.stepId === last.stepId || isSameSkill(first.skillId, last.skillId);
}

function findExplanationOf({
  miss,
  state,
}: {
  miss: Miss;
  state: LessonPlayerState;
}): ExplainingStep | null {
  const ids = [...new Set(state.queue)];
  const questionIndex = ids.indexOf(miss.stepId);

  const explanations = ids.flatMap((id, index) => {
    const step = state.steps[id];
    return isExplaining(step) && isSameSkill(step.skillId, miss.skillId) ? [{ index, step }] : [];
  });

  const before = explanations.findLast(({ index }) => index < questionIndex);
  return (before ?? explanations.find(({ index }) => index > questionIndex))?.step ?? null;
}

export function getStruggleOffer(state: LessonPlayerState): ExplainingStep | null {
  const recent = state.misses.slice(-MISSES_TO_STRUGGLE);
  const [first, last] = recent;

  if (state.phase !== "feedback" || state.quickCheck || !first || !last) {
    return null;
  }

  if (getCurrentStep(state)?.id !== last.stepId || !isSameIdea(first, last)) {
    return null;
  }

  return findExplanationOf({ miss: last, state });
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
