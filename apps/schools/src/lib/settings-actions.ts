"use server";

import { runChange } from "@/lib/run-change";
import {
  type PlanChange,
  changePlan,
  changeSchoolPlan,
} from "@zoonk/core/schools/billing/change-plan";
import { mayTakeRecords } from "@zoonk/core/schools/data/take-records";
import { switchSchoolTool } from "@zoonk/core/schools/settings/change-tools";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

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

const whoseSchema = z.union([
  z.strictObject({ personId: uuidSchema() }),
  z.strictObject({ schoolId: uuidSchema() }),
]);

/** Whether they may download these records now, which asks for the second step while a page still can. */
export async function askToTakeAction(whose: Unchecked<z.input<typeof whoseSchema>>) {
  const parsed = whoseSchema.safeParse(whose);
  return parsed.success ? mayTakeRecords(parsed.data) : { status: "invalid" as const };
}
