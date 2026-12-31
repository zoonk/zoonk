import { type PlayableActivityStep } from "@zoonk/core/lesson-player/playable-lesson";
import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import {
  type DrawnBoard,
  type DrawnExplanationOf,
} from "@zoonk/core/library/drawings/drawn-contract";
import { type LessonPlayerState } from "../lesson-player-state";
import { type PlayableLibraryStep } from "../lesson-player-types";

type BoardContent = ActivityContentFor<"categorize">;

export type DrawnBoardStep = PlayableActivityStep & {
  content: BoardContent & { fields: BoardContent["fields"] & { drawn: DrawnBoard } };
};

/** One situation at a time over the lesson's own endings, put right as it's tapped. */
export function isDrawnBoard(step: PlayableLibraryStep | undefined): step is DrawnBoardStep {
  return (
    step?.kind === "activity" &&
    step.content.template === "categorize" &&
    step.content.fields.drawn !== undefined
  );
}

/** @internal The test that turns every screen asks which ones wait. */
export function getDrawnPlay(
  step: PlayableLibraryStep | undefined,
): DrawnExplanationOf<"tool" | "try" | "watch"> | null {
  const drawn = step?.kind === "explanation" ? step.content.drawn : null;
  return drawn && drawn.kind !== "still" && drawn.kind !== "uses" ? drawn : null;
}

export function isDrawnTry(step: PlayableLibraryStep): boolean {
  return getDrawnPlay(step)?.kind === "try";
}

type Played = Pick<LessonPlayerState, "drawnDone" | "passed" | "steps">;

/** A screen the learner already went past is done, a reopened lesson's included. */
export function isDrawnDone(state: Played, stepId: string): boolean {
  return (
    getDrawnPlay(state.steps[stepId]) !== null &&
    (state.drawnDone.includes(stepId) || state.passed.includes(stepId))
  );
}

/** Its play has to be watched, or its try has to work, before the lesson goes on. */
export function awaitsDrawnPlay(state: Played, step: PlayableLibraryStep): boolean {
  return getDrawnPlay(step) !== null && !isDrawnDone(state, step.id);
}

/** A missed try counts against nobody's score: it only says when the learner could use help. */
export function playDrawing(
  state: LessonPlayerState,
  { stepId, works }: { stepId: string; works: boolean },
): LessonPlayerState {
  if (!works) {
    const skillId = state.steps[stepId]?.skillId ?? null;
    return { ...state, misses: [...state.misses, { skillId, stepId }] };
  }

  return state.drawnDone.includes(stepId)
    ? state
    : { ...state, drawnDone: [...state.drawnDone, stepId], misses: [] };
}

/** A drawn board's score: how many situations went to their place on the first tap. */
export function getFirstTaps(
  { answers, steps }: Pick<LessonPlayerState, "answers" | "steps">,
  stepId: string,
): { correctCount: number; incorrectCount: number } | null {
  const step = steps[stepId];
  const answer = answers[stepId];

  if (!isDrawnBoard(step) || answer?.kind !== "activity" || answer.answer.kind !== "assignment") {
    return null;
  }

  const { pairs } = answer.answer;
  const { items } = step.content.fields;
  const correctCount = items.filter((item) => pairs[item.id] === item.groupId).length;
  return { correctCount, incorrectCount: items.length - correctCount };
}
