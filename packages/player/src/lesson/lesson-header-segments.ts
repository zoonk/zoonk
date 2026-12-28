import { type TaskSegment } from "@zoonk/learn/_components/task-header";
import { isShownFirst } from "../activities/_utils/hands-on-tools";
import { partSegments, readPlayWork } from "../activities/play/play-progress";
import { isDrawnBoard } from "./_utils/drawn-steps";
import { showAttemptAt } from "./_utils/lesson-attempts";
import { exerciseDraft, practicePlace } from "./_utils/lesson-place";
import { isSolution } from "./_utils/lesson-steps";
import { getBoardSegments } from "./drawn/drawn-board-segments";
import { type LessonPlayerState } from "./lesson-player-state";
import { type PlayableLibraryStep } from "./lesson-player-types";

/** The work is one segment and its result lands on it, and a set played on an instrument one for each of its parts. */
function exerciseSegments(
  state: LessonPlayerState,
  step: Extract<PlayableLibraryStep, { kind: "activity" }>,
  segment: TaskSegment,
): TaskSegment[] {
  if (!step.score) {
    return [segment];
  }

  const { parts } = step.score;

  return segment === "current"
    ? partSegments({ current: readPlayWork(exerciseDraft(state, step.id)?.work)?.part ?? 0, parts })
    : parts.map(() => segment);
}

export function getHeaderSegments(
  state: LessonPlayerState,
  segments: TaskSegment[],
): TaskSegment[] {
  return segments.flatMap((segment, index): TaskSegment | TaskSegment[] => {
    const id = state.queue[index];
    const step = id && state.steps[id];

    if (segment === "wrong" && id && isSolution(showAttemptAt(state, index).answers[id])) {
      return "done";
    }

    if (step && isDrawnBoard(step)) {
      return getBoardSegments({ segment, state, step });
    }

    if (
      !step ||
      step.kind !== "activity" ||
      !step.content.practice ||
      state.queue.indexOf(step.id) !== index
    ) {
      return segment;
    }

    const exercise = exerciseSegments(state, step, segment);

    if (!isShownFirst(step.content, state.steps)) {
      return exercise;
    }

    if (segment === "ahead") {
      return ["ahead", ...exercise];
    }

    return segment === "current" && practicePlace(state, step)?.view === "bridge"
      ? ["current", ...exercise.map(() => "ahead" as const)]
      : ["done", ...exercise];
  });
}
