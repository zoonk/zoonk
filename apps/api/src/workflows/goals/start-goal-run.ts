import { type goalGenerationSchema } from "@/lib/openapi/schemas/content-generation";
import { type AnalyticsPlatform } from "@zoonk/core/analytics/shared-properties";
import { type GoalRebuildFollowUp } from "@zoonk/core/goals/goal-rebuild-follow-up";
import { type GoalKind } from "@zoonk/db";
import { type z } from "zod";
import { startOnce } from "../_shared/run-token";
import {
  explainQuestionWorkflow,
  getExplainQuestionToken,
} from "../explain/explain-question-workflow";
import { getGoalContentToken, goalContentWorkflow } from "./goal-content-workflow";
import { getGoalRebuildAsk } from "./goal-rebuild-ask";
import { rebuildGoalCurriculumWorkflow } from "./rebuild-goal-curriculum-workflow";

export type GoalRef = { followUp?: GoalRebuildFollowUp; id: string; kind: GoalKind };

export type GoalGeneration = z.infer<typeof goalGenerationSchema>;

export function toGoalGeneration(
  goal: Pick<GoalRef, "id" | "kind">,
  generationId: string,
): GoalGeneration {
  return {
    generationId,
    goalId: goal.id,
    kind: goal.kind === "explain" ? "explanation" : "curriculum",
  };
}

export async function startGoalRun({
  goal,
  platform,
  researchId,
}: {
  goal: GoalRef;
  platform: AnalyticsPlatform | null;
  researchId: string | null;
}): Promise<string> {
  const { followUp, id: goalId, kind } = goal;

  if (kind === "explain") {
    return startOnce(
      explainQuestionWorkflow,
      [{ goalId, platform }],
      getExplainQuestionToken(goalId),
    );
  }

  if (followUp) {
    return startOnce(
      rebuildGoalCurriculumWorkflow,
      [{ followUp, goalId, platform, researchId }],
      getGoalRebuildAsk({ followUp, goalId }),
    );
  }

  return startOnce(
    goalContentWorkflow,
    [{ goalId, platform, researchId }],
    getGoalContentToken({ goalId }),
  );
}
