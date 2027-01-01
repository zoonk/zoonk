import { type ApprovedRewrites } from "@zoonk/core/brands/changes/approved-rewrites";
import { type OwedFollowUp } from "@zoonk/core/follow-ups/follow-up-contract";
import { getWorkflowMetadata } from "workflow";
import { deliverCourseContent } from "../_shared/course-content-notification";
import { startOnce, waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { holdApprovedRewriteStep, settleHoldStep } from "../brands/steps/hold-steps";
import { endFollowUpStep } from "../follow-ups/steps/follow-up-steps";
import { moveCourse } from "../products/move-course";
import { getLessonContentHookToken } from "./lesson-content-result";
import { lessonContentWorkflow } from "./lesson-content-workflow";
import {
  loadApprovedRewritesStep,
  openLessonRewriteStep,
  restoreEarlierLessonStep,
} from "./steps/approved-rewrite-steps";

type Rewrite = ApprovedRewrites["lessons"][number];

/** Without room on the company's bill, the lesson keeps serving what it has and stays owed. */
async function rewriteLesson(rewrite: Rewrite): Promise<void> {
  const { fixId, lessonId } = rewrite;
  const payer = await holdApprovedRewriteStep(rewrite);

  if (payer.status === "waiting") {
    return;
  }

  const { holdId } = payer;

  try {
    const earlier = await deliverCourseContent(openLessonRewriteStep({ fixId, lessonId }));

    if (!earlier) {
      return;
    }

    try {
      await waitForRun(
        await startOnce(
          lessonContentWorkflow,
          [{ lessonId, wait: "later", ...(holdId && { upkeepHoldId: holdId }) }],
          getLessonContentHookToken(lessonId),
        ),
      );
    } finally {
      await deliverCourseContent(restoreEarlierLessonStep({ earlier, lessonId }));
    }
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }
  }
}

/**
 * Writes what an admin approved in one batch: a course moves to its release first, so its lessons
 * are planned for it, then each lesson is written on the company's bill. One that fails keeps the
 * screens it had and never stops the others. The approval's row stays while a lesson waits for room,
 * so a raised limit, a new month or the daily sweep starts this again.
 */
export async function approvedRewritesWorkflow({
  batchId,
  followUp,
}: {
  batchId: string;
  followUp: Pick<OwedFollowUp, "id" | "revision">;
}): Promise<void> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  const { lessons, release } = await loadApprovedRewritesStep(batchId);

  if (release) {
    const { comparison, courseId, ...state } = release;
    await moveCourse({ comparison, courseId, state, workflowRunId });
  }

  await settle(
    "approvedRewrites",
    lessons.map((lesson) => rewriteLesson(lesson)),
  );

  const left = await loadApprovedRewritesStep(batchId);

  if (left.lessons.length === 0) {
    await endFollowUpStep(followUp);
  }
}
