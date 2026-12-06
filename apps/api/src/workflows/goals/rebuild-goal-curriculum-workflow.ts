import { type GoalRebuildFollowUp } from "@zoonk/core/goals/goal-rebuild-follow-up";
import { GOAL_READY_STEP } from "@zoonk/core/library/generation/generation-steps";
import { getWorkflowMetadata, sleep } from "workflow";
import { repeatUntil } from "../_shared/repeat-until";
import { claimRunToken, waitForRunToken } from "../_shared/run-token";
import {
  type GoalContentInput,
  getGoalContentToken,
  goalContentWorkflow,
  reportMissingGoal,
} from "./goal-content-workflow";
import {
  admitGoalRebuildStep,
  finishGoalRebuildStep,
  isGoalResearchPendingStep,
  readGoalGraphStateStep,
} from "./steps/goal-build-outcome-steps";
import { goalProgressStep } from "./steps/goal-progress-step";
import { recordGoalRunStep } from "./steps/record-goal-run-step";

const RESEARCH_POLL = "10s";
const MAX_RESEARCH_POLLS = 60;

export type RebuildGoalCurriculumInput = GoalContentInput & { followUp: GoalRebuildFollowUp };

/* oxlint-disable no-await-in-loop -- Each poll reads the live holder and its newly saved graph. */
async function waitForSavedGraph(goalId: string) {
  if (!(await waitForRunToken(getGoalContentToken({ goalId, rebuild: true })))) {
    throw new Error(`The curriculum is still being rebuilt for ${goalId}`);
  }

  for (;;) {
    const state = await readGoalGraphStateStep(goalId);

    if (state !== "building") {
      return state;
    }

    const claim = await claimRunToken(getGoalContentToken({ goalId }));

    if (!claim.conflict) {
      return readGoalGraphStateStep(goalId);
    }

    await sleep("3s");
  }
}
/* oxlint-enable no-await-in-loop */

/**
 * A changed exam country owes research for the new country's exam alongside this rebuild, so the
 * rebuild waits for it to link that exam's notice. Research that outlasts the wait is left behind,
 * as a first build leaves it.
 */
function waitForGoalResearch(goalId: string): Promise<boolean> {
  return repeatUntil({
    done: (pending) => !pending,
    run: () => isGoalResearchPendingStep(goalId),
    times: MAX_RESEARCH_POLLS,
    wait: () => sleep(RESEARCH_POLL),
  });
}

/**
 * A run can start for an ask that was just done or replaced (a retry that read the row as its run
 * ended). A rebuild whose ask is no longer owed, or whose allowance ran out, leaves the saved plan ready.
 */
export async function rebuildGoalCurriculumWorkflow(input: RebuildGoalCurriculumInput) {
  "use workflow";

  const { followUp, goalId } = input;
  const { workflowRunId: generationId } = getWorkflowMetadata();
  let outcome: "failed" | "finished" | "notOwed" = "failed";

  try {
    await recordGoalRunStep({ clearFailure: false, followUp, generationId, goalId });
    const state = await waitForSavedGraph(goalId);
    await waitForGoalResearch(goalId);
    const work = await admitGoalRebuildStep({ followUp, goalId });

    if (work === "missing") {
      outcome = "finished";
      return await reportMissingGoal(goalId);
    }

    if (!work) {
      outcome = "notOwed";

      await goalProgressStep(
        { entityId: goalId, status: "completed", step: GOAL_READY_STEP },
        { last: true },
      );

      return { goalId, speculativeLessonIds: [], status: "ready" as const };
    }

    const result = await goalContentWorkflow({
      ...input,
      audience: work.graphSaved ? undefined : work.audience,
      rebuild: state === "saved" && !work.graphSaved,
    });

    outcome = "finished";
    return result;
  } finally {
    if (outcome !== "notOwed") {
      await finishGoalRebuildStep({ failed: outcome === "failed", followUp, generationId, goalId });
    }
  }
}
