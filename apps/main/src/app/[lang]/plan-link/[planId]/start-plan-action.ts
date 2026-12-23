"use server";

import { pathLinkStartInputSchema } from "@zoonk/core/plans/plan-link-contract";
import { isBotGuest } from "@zoonk/learner-web/lib/bot/is-bot-guest";
import { LOCALE_FIELD } from "@zoonk/learner-web/lib/goals/goal-start-hrefs";
import {
  type PlanLinkStart,
  startPlanLinkGoal,
} from "@zoonk/learner-web/lib/goals/start-plan-link-goal";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";

export async function startPlanAction(
  planId: Unchecked<string>,
  formData: FormData,
): Promise<PlanLinkStart> {
  const input = pathLinkStartInputSchema.safeParse({
    language: formData.get(LOCALE_FIELD) || undefined,
    timeZone: formData.get("timeZone") || undefined,
  });

  if (!input.success || !isUuid(planId)) {
    await logRefusedInput("startPlanAction", input.error);
    return { status: "failed" };
  }

  if (await isBotGuest()) {
    return { reason: "signUpRequired", status: "limitReached" };
  }

  return startPlanLinkGoal({ input: input.data, planId });
}
