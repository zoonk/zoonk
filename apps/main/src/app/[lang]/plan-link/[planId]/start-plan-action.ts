"use server";

import { pathLinkStartInputSchema } from "@zoonk/core/plans/plan-link-contract";
import { type CourseStartFailure } from "@zoonk/learner-web/components/course-start/use-course-start";
import { startPlanLinkGoal } from "@zoonk/learner-web/lib/goals/start-plan-link-goal";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";

export type StartPlanState = { failure: CourseStartFailure } | { started: true } | null;

export async function startPlanAction(
  planId: Unchecked<string>,
  _state: StartPlanState,
  formData: FormData,
): Promise<StartPlanState> {
  const input = pathLinkStartInputSchema.safeParse({
    timeZone: formData.get("timeZone") || undefined,
  });

  if (!input.success || !isUuid(planId)) {
    await logRefusedInput("startPlanAction", input.error);
    return { failure: { status: "failed" } };
  }

  const result = await startPlanLinkGoal({ input: input.data, planId });

  return result.status === "limitReached" || result.status === "failed"
    ? { failure: result }
    : { started: true };
}
