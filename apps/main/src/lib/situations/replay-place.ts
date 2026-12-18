import { type LessonPlace } from "@zoonk/core/lesson-player/lesson-place-contract";
import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { isUuid } from "@zoonk/utils/uuid";

/** A world's decision row opens its lesson again on the screen where that decision is made. */
export const REPLAY_STEP_PARAM = "replay";

/**
 * Every situation screen of a lesson carries the same situation, so a kept decision from any of
 * them is replayed on the lesson's run screen, with the screens before it one tap back.
 */
export function getReplayPlace(
  lesson: Pick<PlayableLibraryLesson, "steps">,
  replay: string | string[] | undefined,
): LessonPlace | undefined {
  const kept =
    typeof replay === "string" && isUuid(replay)
      ? lesson.steps.find((step) => step.id === replay && step.kind === "simulation")
      : undefined;

  const decision =
    kept &&
    lesson.steps.find((step) => step.kind === "simulation" && step.content.screen.kind === "run");

  return decision
    ? {
        atMap: false,
        challenges: [],
        examples: [],
        guesses: [],
        missing: [],
        samples: [],
        stepId: decision.id,
      }
    : undefined;
}
