"use server";

import { type CourseStartFailure } from "@/components/public/use-course-start";
import { startPlanLinkGoal } from "@/lib/goals/start-plan-link-goal";
import { logRefusedInput } from "@/lib/refused-input";
import { pathLinkStartInputSchema } from "@zoonk/core/plans/plan-link-contract";
import { isUuid } from "@zoonk/utils/uuid";

export type StartPlanState = { failure: CourseStartFailure } | { started: true } | null;

export async function startPlanAction(
  planId: string,
  _state: StartPlanState,
  formData: FormData,
): Promise<StartPlanState> {
  const input = pathLinkStartInputSchema.safeParse({
    timeZone: formData.get("timeZone") || undefined,
    title: formData.get("title") || undefined,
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
