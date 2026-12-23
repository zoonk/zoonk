import { getWorkflowMetadata } from "workflow";
import { startOnce, waitForRunToken } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { type LessonPayer } from "../brands/pay-lesson";
import { holdLessonUpkeepStep, settleHoldStep } from "../brands/steps/hold-steps";
import { getLessonContentHookToken } from "../lessons/lesson-content-result";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { pullLessonStep } from "../review-flags/steps/pull-lesson-step";
import {
  prepareFlaggedContentStep,
  recordFailedDrillRewriteStep,
  recordFailedItemRewriteStep,
  rewriteFlaggedDrills,
  rewriteFlaggedItems,
} from "./steps/flagged-content-steps";

export type FlaggedContentResult = {
  drillsRewritten: number;
  itemsRewritten: number;
  lessonsPulled: string[];
};

/** Who pays is settled before the lesson comes down, so one that has to wait stays up as it is. */
async function pullPaidLesson(
  lessonId: string,
  runId: string,
): Promise<{ lessonId: string; payer: LessonPayer }[]> {
  const payer = await holdLessonUpkeepStep({ lessonId, runId });

  if (payer.status === "waiting") {
    return [];
  }

  const { holdId } = payer;

  if (await pullLessonStep(lessonId)) {
    return [{ lessonId, payer: { holdId } }];
  }

  if (holdId) {
    await settleHoldStep(holdId);
  }

  return [];
}

export async function flaggedContentWorkflow({
  flagIds,
}: { flagIds?: string[] } = {}): Promise<FlaggedContentResult> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();

  // The daily sweep's run and an admin's Rewrite now can list the same flags; taking turns means
  // each lists them only after the run before it resolved what it rewrote. Flags a run never got to
  // stay open for the next one.
  if (!(await waitForRunToken("flagged-content"))) {
    return { drillsRewritten: 0, itemsRewritten: 0, lessonsPulled: [] };
  }

  const { drillGroups, itemRewrites, lessonIds } = await prepareFlaggedContentStep({ flagIds });

  const pulled = await Promise.all(
    lessonIds.map((lessonId) => pullPaidLesson(lessonId, workflowRunId)),
  );

  const rewrites = pulled.flat();
  const lessonsPulled = rewrites.map(({ lessonId }) => lessonId);

  const [, rewritten, items] = await Promise.all([
    Promise.all(
      rewrites.map((rewrite) =>
        startOnce(lessonContentWorkflow, [rewrite], getLessonContentHookToken(rewrite.lessonId)),
      ),
    ),
    settle(
      "flaggedDrills",
      drillGroups.map((group) => rewriteFlaggedDrills({ group, workflowRunId })),
    ),
    settle(
      "flaggedItems",
      itemRewrites.map((rewrite) => rewriteFlaggedItems({ rewrite, workflowRunId })),
    ),
  ]);

  await Promise.all(
    rewritten.flatMap((result, index) => {
      const group = drillGroups[index];
      return result.status === "rejected" && group ? [recordFailedDrillRewriteStep(group)] : [];
    }),
  );

  await Promise.all(
    items.flatMap((result, index) => {
      const rewrite = itemRewrites[index];
      return result.status === "rejected" && rewrite ? [recordFailedItemRewriteStep(rewrite)] : [];
    }),
  );

  const drillsRewritten = rewritten.reduce(
    (total, result) => total + (result.status === "fulfilled" ? result.value : 0),
    0,
  );

  const itemsRewritten = items.reduce(
    (total, result) => total + (result.status === "fulfilled" ? result.value : 0),
    0,
  );

  return { drillsRewritten, itemsRewritten, lessonsPulled };
}
