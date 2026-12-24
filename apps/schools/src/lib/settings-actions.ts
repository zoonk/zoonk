"use server";

import { runChange } from "@/lib/run-change";
import {
  type PlanChange,
  changePlan,
  changeSchoolPlan,
} from "@zoonk/core/schools/billing/change-plan";
import { switchSchoolTool } from "@zoonk/core/schools/settings/change-tools";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";

export async function switchToolAction(sent: Unchecked<z.input<typeof switchSchoolTool.input>>) {
  return runChange(switchSchoolTool, sent);
}

/** Starts the trial, pays, stops or changes what's paid for. A `url` is Stripe's page to go on to. */
export async function changePlanAction(sent: Unchecked<PlanChange>, locale: Unchecked<string>) {
  const parsed = changePlan.input.safeParse(sent);

  return parsed.success
    ? changeSchoolPlan({
        language: getSupportedLocaleFromLanguage(typeof locale === "string" ? locale : ""),
        sent: parsed.data,
      })
    : { status: "invalid" as const };
}
