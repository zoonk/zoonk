"use server";

import { pathGoalCreateInputSchema } from "@zoonk/core/goals/goal-path-contract";
import { type CreateGoalsOutcome } from "@zoonk/learn/onboarding/onboarding-actions";
import { startPlanLinkGoal } from "@zoonk/learner-web/lib/goals/start-plan-link-goal";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { readFirstLessonAction } from "@zoonk/learner-web/onboarding/first-lesson-action";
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

  if (result.status !== "started") {
    return result;
  }

  const { firstLesson } = await readFirstLessonAction(result.goalId);

  return { firstLesson, goalId: result.goalId, status: "created" };
}
