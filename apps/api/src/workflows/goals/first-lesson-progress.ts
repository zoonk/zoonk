import { type OnboardingProgress } from "@zoonk/core/analytics/onboarding-progress";
import { sleep } from "workflow";
import { type Run } from "workflow/api";
import { WorkflowRunCancelledError, WorkflowRunFailedError } from "workflow/errors";
import { repeatUntil } from "../_shared/repeat-until";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { type lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { readLessonStatusStep } from "../lessons/steps/read-lesson-status-step";
import { type OpeningLesson, readOpeningLessonStep } from "./steps/goal-opening-steps";
import { goalProgressStep } from "./steps/goal-progress-step";

const FOLLOW_WAIT = "5s";
const MAX_FOLLOWS = 36;

export type LessonRun = Run<Awaited<ReturnType<typeof lessonContentWorkflow>>>;

export async function followLesson(lessonId: string): Promise<boolean> {
  const status = await repeatUntil({
    done: (current) => current !== "generating",
    run: () => readLessonStatusStep(lessonId),
    times: MAX_FOLLOWS,
    wait: () => sleep(FOLLOW_WAIT),
  });

  return status === "ready";
}

/** Whether the lesson can be played once its run ends. */
export async function waitForLessonRun(run: LessonRun, lessonId: string): Promise<boolean> {
  // A lesson run that failed reports itself, and one that was cancelled was stopped on purpose.
  const result = await run.returnValue.catch((error: unknown) => {
    if (WorkflowRunFailedError.is(error) || WorkflowRunCancelledError.is(error)) {
      return null;
    }

    throw error;
  });

  return result?.status === "busy" ? followLesson(lessonId) : result?.status === "ready";
}

export function reportLessonWriting(goalId: string, lesson: OpeningLesson): Promise<void> {
  return goalProgressStep({
    entityId: goalId,
    lessonId: lesson.id,
    lessonMinutes: lesson.minutes,
    lessonTitle: lesson.title,
    status: "started",
    step: "writeFirstLesson",
  });
}

export function reportLessonReady(
  goalId: string,
  lessonId: string,
  cache?: OnboardingProgress["cache"],
): Promise<void> {
  return goalProgressStep(
    { entityId: goalId, lessonId, status: "completed", step: "firstLessonReady" },
    { cache },
  );
}

/**
 * Tells a learner about the first lesson their own plan picked, such as an exam's: which it is,
 * then when they can play it. Only the report can fail, never the plan it comes from.
 */
export async function reportPlanLesson({
  goalId,
  reportedLessonId,
  writing,
}: {
  goalId: string;
  /** A first lesson the run picked before the plan, and reports itself. */
  reportedLessonId: string | null;
  /** The run writing the plan's first lesson, when this plan started one. */
  writing?: { lessonId: string; run: LessonRun };
}): Promise<void> {
  try {
    const lesson = await readOpeningLessonStep(goalId);

    if (!lesson || lesson.id === reportedLessonId) {
      return;
    }

    await reportLessonWriting(goalId, lesson);

    const ready =
      writing?.lessonId === lesson.id
        ? await waitForLessonRun(writing.run, lesson.id)
        : await followLesson(lesson.id);

    if (ready) {
      await reportLessonReady(goalId, lesson.id);
    }
  } catch (error) {
    await reportFromWorkflow("Telling a learner about their plan's first lesson failed", { error });
  }
}
