import { type HeldLesson } from "@zoonk/core/teams/jobs";
import { startOnce, waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { settleHoldStep } from "../brands/steps/hold-steps";
import { getLessonContentHookToken } from "../lessons/lesson-content-result";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";

/**
 * The hold goes with the run and ends with it. When somebody else's run is already writing the lesson, that one
 * pays and this hold is given back whole.
 */
async function writeLesson({ holdId, lessonId }: HeldLesson): Promise<void> {
  try {
    await waitForRun(
      await startOnce(
        lessonContentWorkflow,
        [{ lessonId, payer: { holdId }, wait: "soon" }],
        getLessonContentHookToken(lessonId),
      ),
    );
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }
  }
}

/** All at once: whoever reads the course before saying yes waits for the last one. */
export async function writeLessons(lessons: readonly HeldLesson[]): Promise<void> {
  await settle(
    "teamsLessons",
    lessons.map((lesson) => writeLesson(lesson)),
  );
}
