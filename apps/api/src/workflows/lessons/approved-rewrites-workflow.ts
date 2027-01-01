import { type ApprovedRewrites } from "@zoonk/core/brands/changes/approved-rewrites";
import { getWorkflowMetadata } from "workflow";
import { deliverCourseContent } from "../_shared/course-content-notification";
import { startOnce, waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { giveBackUnusedStep, holdApprovedRewriteStep } from "../brands/steps/hold-steps";
import { moveCourse } from "../products/move-course";
import { getLessonContentHookToken } from "./lesson-content-result";
import { lessonContentWorkflow } from "./lesson-content-workflow";
import {
  loadApprovedRewritesStep,
  openLessonRewriteStep,
  restoreEarlierLessonStep,
} from "./steps/approved-rewrite-steps";

type Rewrite = ApprovedRewrites["lessons"][number];

/**
 * Without room on the company's bill the lesson keeps serving what it has, and the hourly bills run
 * starts this again once there is (`listRewritesToStart`).
 */
async function rewriteLesson(rewrite: Rewrite): Promise<void> {
  const { fixId, lessonId } = rewrite;
  const payer = await holdApprovedRewriteStep(rewrite);

  if (payer.status === "waiting") {
    return;
  }

  const { holdId } = payer;

  try {
    const opened = await openLessonRewriteStep({ fixId, lessonId });
    const earlier = opened.value;

    if (!earlier) {
      return;
    }

    // From here the lesson is closed, so whatever fails puts its earlier screens back.
    try {
      await deliverCourseContent(Promise.resolve(opened));

      await waitForRun(
        await startOnce(
          lessonContentWorkflow,
          [{ lessonId, payer: { holdId }, wait: "later" }],
          getLessonContentHookToken(lessonId),
        ),
      );
    } finally {
      await deliverCourseContent(restoreEarlierLessonStep({ earlier, lessonId }));
    }
  } finally {
    await giveBackUnusedStep(holdId);
  }
}

/**
 * Writes what an admin approved in one batch: a course moves to its release first, so its lessons
 * are planned for it, then each lesson is written on the company's bill. One that fails keeps the
 * screens it had and never stops the others.
 */
export async function approvedRewritesWorkflow({ batchId }: { batchId: string }): Promise<void> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  const approved = await loadApprovedRewritesStep(batchId);

  if (!approved) {
    return;
  }

  const { lessons, release } = approved;

  if (release) {
    const { comparison, courseId, ...state } = release;
    await moveCourse({ comparison, courseId, state, workflowRunId });
  }

  await settle(
    "approvedRewrites",
    lessons.map((lesson) => rewriteLesson(lesson)),
  );
}
