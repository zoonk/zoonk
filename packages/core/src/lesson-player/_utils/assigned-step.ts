import "server-only";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { type PlayableLibraryStep } from "../playable-lesson";
import { type findPlayableStepRow } from "./lesson-rows";
import { findLastLessonFinish } from "./lesson-runs";
import { assignScene, lessonSeed } from "./shown-step-options";

type PlayableStepRow = NonNullable<Awaited<ReturnType<typeof findPlayableStepRow>>>;

/** The scene the learner was shown, picked from the same finish the screen is laid out from. */
export async function assignedStep({
  before,
  learner,
  row,
  step,
}: {
  before: Date;
  learner: LearnerScope;
  row: PlayableStepRow;
  step: PlayableLibraryStep;
}) {
  if (step.kind !== "activity" || step.content.template !== "scene") {
    return step;
  }

  const finishedAt = await findLastLessonFinish({ ...learner, before, lessonId: row.lessonId });

  return assignScene({
    language: row.lesson.language,
    seed: `${lessonSeed(learner.userId, row.lessonId, finishedAt)}:${step.id}`,
    step,
  });
}
