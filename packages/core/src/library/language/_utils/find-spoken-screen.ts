import "server-only";
import { type LearnerScope } from "../../../learner/_utils/learner-scope";
import { findLessonRun } from "../../../lesson-player/_utils/lesson-runs";
import { type OpenedRun, findOpenerRun } from "../../../lesson-player/_utils/opener-run";
import { opensHere } from "../../_utils/opens-here";
import { type SpokenStep, findSpokenStep } from "./find-spoken-step";

/**
 * Null for a screen of the run's own lesson, undefined for a run the screen can't be answered in.
 */
async function findRunItOpens({
  learner,
  runId,
  step,
}: {
  learner: LearnerScope;
  runId?: string;
  step: SpokenStep;
}): Promise<OpenedRun | null | undefined> {
  if (!runId || (await findLessonRun({ ...learner, lessonId: step.lessonId, runId }))) {
    return null;
  }

  const opened = await findOpenerRun({
    learner,
    lesson: {
      id: step.lessonId,
      language: step.learnerLanguage,
      targetLanguage: step.targetLanguage,
    },
    runId,
  });

  return opened && !opened.run.endedAt ? opened : undefined;
}

/**
 * The screen said aloud, and the run of another lesson it opens. Null when it can't be answered.
 */
export async function findSpokenScreen({
  covered,
  learner,
  runId,
  stepId,
}: {
  covered: boolean;
  learner: LearnerScope;
  runId?: string;
  stepId: string;
}): Promise<{ opened: OpenedRun | null; step: SpokenStep } | null> {
  const step = await findSpokenStep({ covered, stepId, userId: learner.userId });

  if (!step || !(await opensHere(learner, { id: step.lessonId, kind: "lesson" }))) {
    return null;
  }

  const opened = await findRunItOpens({ learner, runId, step });
  return opened === undefined ? null : { opened, step };
}
