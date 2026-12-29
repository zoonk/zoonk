import { type AnalyticsPlatform } from "@zoonk/core/analytics/shared-properties";
import { getWorkflowMetadata } from "workflow";
import { start } from "workflow/api";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { startOnce } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { settleHoldStep } from "../brands/steps/hold-steps";
import {
  draftChapterCoversStep,
  holdChapterCoversStep,
  listCoversAheadStep,
  saveChapterCoversStep,
} from "./steps/lesson-covers-steps";

type ChapterCoversInput = {
  analytics: ContentAnalytics;
  chapterId: string;
  guestId: string | null;
};

function getChapterCoversToken(chapterId: string): string {
  return `chapter-covers:${chapterId}`;
}

type ChapterCoversResult = "changed" | "skipped" | "waiting" | "written";

/**
 * Writes the covers one chapter's lessons miss, holding its token through `startOnce`.
 *
 * @public Tests run it whole.
 */
export async function chapterCoversWorkflow({
  analytics,
  chapterId,
  guestId,
}: ChapterCoversInput): Promise<ChapterCoversResult> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  const payer = await holdChapterCoversStep({ chapterId, guestId, runId: workflowRunId });

  if (payer.status === "waiting") {
    return "waiting";
  }

  const { holdId } = payer;

  try {
    const covers = await draftChapterCoversStep({
      analytics: { ...analytics, ...(holdId && { holdId }) },
      chapterId,
      guestId,
      workflowRunId,
    });

    return covers ? await saveChapterCoversStep(covers) : "skipped";
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }
  }
}

type GoalCoversInput = { goalId: string; platform?: AnalyticsPlatform | null };

/** @public Tests run it whole. */
export async function goalCoversWorkflow({ goalId, platform }: GoalCoversInput): Promise<void> {
  "use workflow";

  const ahead = await listCoversAheadStep(goalId);

  if (!ahead) {
    return;
  }

  const { chapterIds, guestId, userId } = ahead;
  const analytics = { distinctId: userId, goalId, platform };

  await settle(
    "chapterCoversStart",
    chapterIds.map((chapterId) =>
      startOnce(
        chapterCoversWorkflow,
        [{ analytics, chapterId, guestId }],
        getChapterCoversToken(chapterId),
      ),
    ),
  );
}

/**
 * Writes the covers a goal's learner is about to see. A run of its own, so no lesson, outline or
 * plan waits for a picture and a line: a lesson shows its description until they come.
 */
export async function startGoalCovers(input: GoalCoversInput): Promise<void> {
  await settle("goalCoversStart", [start(goalCoversWorkflow, [input])]);
}
