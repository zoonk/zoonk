import { startOnce } from "@/workflows/_shared/run-token";
import {
  explainQuestionWorkflow,
  getExplainQuestionToken,
} from "@/workflows/explain/explain-question-workflow";
import { getGoalContentToken, goalContentWorkflow } from "@/workflows/goals/goal-content-workflow";
import { getGoalRebuildAsk } from "@/workflows/goals/goal-rebuild-ask";
import { rebuildGoalCurriculumWorkflow } from "@/workflows/goals/rebuild-goal-curriculum-workflow";
import { type AnalyticsPlatform } from "@zoonk/core/analytics/shared-properties";
import { type GoalRebuildFollowUp } from "@zoonk/core/goals/goal-rebuild-follow-up";
import { type GoalKind } from "@zoonk/db";
import { type z } from "zod";
import { type goalGenerationSchema } from "../../lib/openapi/schemas/content-generation";

export type GoalRef = { followUp?: GoalRebuildFollowUp; id: string; kind: GoalKind };
export type GoalGeneration = z.infer<typeof goalGenerationSchema>;

export async function startGoalRun({
  platform,
  goal,
  researchId,
}: {
  goal: GoalRef;
  platform: AnalyticsPlatform | null;
  researchId: string | null;
}): Promise<GoalGeneration> {
  if (goal.kind === "explain") {
    const generationId = await startOnce(
      explainQuestionWorkflow,
      [{ goalId: goal.id, platform }],
      getExplainQuestionToken(goal.id),
    );

    return { generationId, goalId: goal.id, kind: "explanation" };
  }

  if (goal.followUp) {
    const { followUp } = goal;

    const generationId = await startOnce(
      rebuildGoalCurriculumWorkflow,
      [{ followUp, goalId: goal.id, platform, researchId }],
      getGoalRebuildAsk({ followUp, goalId: goal.id }),
    );

    return { generationId, goalId: goal.id, kind: "curriculum" };
  }

  const generationId = await startOnce(
    goalContentWorkflow,
    [{ goalId: goal.id, platform, researchId }],
    getGoalContentToken({ goalId: goal.id }),
  );

  return { generationId, goalId: goal.id, kind: "curriculum" };
}
