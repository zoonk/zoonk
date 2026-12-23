import "server-only";
import { type PlayableLibraryStep } from "../playable-lesson";
import { type findPlayableStepRow } from "./lesson-rows";
import { findLastLessonFinish } from "./lesson-runs";
import { assignScene, lessonSeed } from "./shown-step-options";

type PlayableStepRow = NonNullable<Awaited<ReturnType<typeof findPlayableStepRow>>>;

export async function assignedStep(
  step: PlayableLibraryStep,
  row: PlayableStepRow,
  userId: string,
  before: Date,
) {
  if (step.kind !== "activity" || step.content.template !== "scene") {
    return step;
  }

  const finishedAt = await findLastLessonFinish({ before, lessonId: row.lessonId, userId });

  return assignScene({
    language: row.lesson.language,
    seed: `${lessonSeed(userId, row.lessonId, finishedAt)}:${step.id}`,
    step,
  });
}
