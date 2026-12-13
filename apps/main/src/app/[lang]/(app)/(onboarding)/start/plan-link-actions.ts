"use server";

import { startPlanLinkGoal } from "@/lib/goals/start-plan-link-goal";
import { logRefusedInput } from "@/lib/refused-input";
import { getGoalGenerationId } from "@zoonk/core/goals/get-goal-generation-id";
import { pathGoalCreateInputSchema } from "@zoonk/core/goals/goal-path-contract";
import { type CreateGoalsOutcome } from "@zoonk/learn/onboarding/onboarding-actions";
import { isUuid } from "@zoonk/utils/uuid";

export async function createGoalsFromPlanLinkAction(
  planId: string,
  input: unknown,
): Promise<CreateGoalsOutcome> {
  const parsed = pathGoalCreateInputSchema.safeParse(input);
  const [draft] = parsed.success ? parsed.data.goals : [];

  if (!parsed.success || !draft || !isUuid(planId)) {
    await logRefusedInput("createGoalsFromPlanLinkAction", parsed.error);
    return { status: "failed" };
  }

  const result = await startPlanLinkGoal({
    input: { targetDate: draft.targetDate, timeZone: parsed.data.timeZone, title: draft.title },
    planId,
  });

  if (result.status === "owner") {
    return { generationId: null, goalId: result.goalId, status: "created" };
  }

  if (result.status !== "created") {
    return result;
  }

  const generation = await getGoalGenerationId({ goalId: result.goalId });

  return {
    generationId: generation.status === "ready" ? generation.generationId : null,
    goalId: result.goalId,
    status: "created",
  };
}
