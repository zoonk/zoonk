"use server";

import { runChange } from "@/lib/run-change";
import {
  type PlanChange,
  changePlan,
  changeSchoolPlan,
} from "@zoonk/core/schools/billing/change-plan";
import { switchSchoolTool } from "@zoonk/core/schools/settings/change-tools";
import { leaveFromAction } from "@zoonk/learner-web/lib/leave-from-action";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";

export async function switchToolAction(sent: Unchecked<z.input<typeof switchSchoolTool.input>>) {
  return runChange(switchSchoolTool, sent);
}

/** Starts the trial, pays, stops or changes what's paid for. The card is typed on Stripe's own page. */
export async function changePlanAction(sent: Unchecked<PlanChange>, locale: Unchecked<string>) {
  const parsed = changePlan.input.safeParse(sent);

  if (!parsed.success) {
    return { status: "invalid" as const };
  }

  const answer = await changeSchoolPlan({
    language: getSupportedLocaleFromLanguage(typeof locale === "string" ? locale : ""),
    sent: parsed.data,
  });

  if (answer.status === "ready" && answer.data.url) {
    leaveFromAction(answer.data.url);
  }

  return answer;
}
