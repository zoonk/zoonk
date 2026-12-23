"use server";

import { isBotGuest } from "@/lib/bot/is-bot-guest";
import { type PlanLinkStart, startPlanLinkGoal } from "@/lib/goals/start-plan-link-goal";
import { LOCALE_FIELD } from "@/lib/public/public-hrefs";
import { logRefusedInput } from "@/lib/refused-input";
import { pathLinkStartInputSchema } from "@zoonk/core/plans/plan-link-contract";
import { isUuid } from "@zoonk/utils/uuid";

export async function startPlanAction(planId: string, formData: FormData): Promise<PlanLinkStart> {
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
