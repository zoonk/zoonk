"use server";

import { pathGoalCreateInputSchema } from "@zoonk/core/goals/goal-path-contract";
import { type CreateGoalsOutcome } from "@zoonk/learn/onboarding/onboarding-actions";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { startPlanLinkGoal } from "../lib/goals/start-plan-link-goal";
import { logRefusedInput } from "../lib/refused-input";
import { readFirstLessonAction } from "./first-lesson-action";

export async function createGoalsFromPlanLinkAction(
  planId: Unchecked<string>,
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
