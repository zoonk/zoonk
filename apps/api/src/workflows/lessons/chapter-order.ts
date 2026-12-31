import { waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { type LessonContentInput } from "./lesson-content-workflow";
import { findLessonBeforeStep, findUnwrittenLessonAfterStep } from "./steps/chapter-order-steps";
import { lessonProgressStep } from "./steps/lesson-progress-step";

type Ordering = {
  input: LessonContentInput;
  /** Starts a lesson's run, or finds the one it has, and returns its id. */
  startLesson: (lesson: Pick<LessonContentInput, "lessonId" | "wait">) => Promise<string>;
};

async function writeLessonBefore({ input: { lessonId, wait }, startLesson }: Ordering) {
  const before = await findLessonBeforeStep(lessonId);

  if (!before) {
    return;
  }

  await lessonProgressStep({ entityId: lessonId, status: "started", step: "writeLesson" });
  const runId = before.runId ?? (await startLesson({ lessonId: before.lessonId, wait }));
  await waitForRun(runId, "5s");
}

/**
 * A language lesson is written from what its chapter's earlier lessons taught, so it waits for the
 * nearest one still to write, whose own run does the same. When that one can't be written, this one
 * goes on without it: nobody waits on a lesson that isn't coming.
 */
export async function waitForLessonBefore(ordering: Ordering): Promise<void> {
  await settle("lessonBefore", [writeLessonBefore(ordering)]);
}

/**
 * Someone is waiting for this lesson, so they'll want the next one in minutes, about as long as it
 * takes to write. Nobody waits for that one, so its run starts no other and a chapter is never
 * written for someone who left. A company pays only for lessons its learners reach.
 */
export async function writeLessonAfter({
  input: { analytics, lessonId, wait },
  startLesson,
}: Ordering): Promise<void> {
  if (wait !== "learner" || analytics?.holdId) {
    return;
  }

  const next = await findUnwrittenLessonAfterStep(lessonId);

  if (next) {
    await startLesson({ lessonId: next });
  }
}
