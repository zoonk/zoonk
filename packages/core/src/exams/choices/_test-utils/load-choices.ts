import { db, foundRow } from "@zoonk/db";
import { parsePlanSettings } from "../../../plans/path/plan-state";

export async function loadChoices(planId: string) {
  const plan = foundRow(await db.query.plans.findFirst({ where: { id: planId } }));
  return parsePlanSettings(plan.settings).examChoices;
}
