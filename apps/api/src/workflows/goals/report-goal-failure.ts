import { WORKFLOW_ERROR_STEP } from "@zoonk/core/workflows/steps";
import { trackGenerationFailedStep } from "../_shared/generation-failed-step";
import { type GoalContentResult } from "./goal-content-workflow";
import { type GoalRunContext } from "./goal-run-context";
import { recordGoalBuildFailureStep } from "./steps/goal-build-outcome-steps";
import { goalProgressStep } from "./steps/goal-progress-step";

export async function reportBuildFailure({
  context,
  goalId,
  last = true,
}: {
  context: GoalRunContext;
  goalId: string;
  last?: boolean;
}) {
  await Promise.all([
    goalProgressStep(
      {
        entityId: goalId,
        reason: "aiGenerationFailed",
        status: "error",
        step: WORKFLOW_ERROR_STEP,
      },
      { last },
    ),
    recordGoalBuildFailureStep({ generationId: context.workflowRunId, goalId }),
    trackGenerationFailedStep({
      analytics: context.analytics,
      contentKind: "curriculum",
      task: "goal-content",
    }),
  ]);
}

export async function reportMissingGoal(goalId: string): Promise<GoalContentResult> {
  await goalProgressStep(
    { entityId: goalId, reason: "notFound", status: "error", step: WORKFLOW_ERROR_STEP },
    { last: true },
  );

  return { goalId, speculativeLessonIds: [], status: "missing" };
}
