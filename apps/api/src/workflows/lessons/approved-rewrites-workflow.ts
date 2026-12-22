import { type ApprovedRewrites } from "@zoonk/core/brands/changes/approved-rewrites";
import { getWorkflowMetadata, sleep } from "workflow";
import { deliverCourseContent } from "../_shared/course-content-notification";
import { repeatUntil } from "../_shared/repeat-until";
import { startOnce, waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { holdLessonUpkeepStep, settleHoldStep } from "../brands/steps/hold-steps";
import { moveCourse } from "../products/move-course";
import { getLessonContentHookToken } from "./lesson-content-result";
import { lessonContentWorkflow } from "./lesson-content-workflow";
import {
  loadApprovedRewritesStep,
  openLessonRewriteStep,
  restoreEarlierLessonStep,
} from "./steps/approved-rewrite-steps";

/** A new month opens a full bill again, and a company raises its limit sooner than that. */
const ROOM_WAIT = "6h";
const MAX_ROOM_WAITS = 140;

type Rewrite = ApprovedRewrites["lessons"][number];

/** Still `waiting` when the company's bill had no room for it in over a month. */
function waitForRoom({ fixId, lessonId }: Rewrite) {
  return repeatUntil({
    done: (payer) => payer.status === "ready",
    run: () => holdLessonUpkeepStep({ lessonId, runId: fixId }),
    times: MAX_ROOM_WAITS,
    wait: () => sleep(ROOM_WAIT),
  });
}

/** The lesson keeps serving what it has until there's room to write it again. */
async function rewriteLesson(rewrite: Rewrite): Promise<void> {
  const { fixId, lessonId } = rewrite;
  const payer = await waitForRoom(rewrite);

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
