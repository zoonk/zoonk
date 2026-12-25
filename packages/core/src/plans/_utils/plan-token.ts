import "server-only";
import { db } from "@zoonk/db";
import { type PlanContext, loadPlanContext } from "./plan-context";

/**
 * Reads the plan's token before anything a run plans from, so a write landing meanwhile fails the
 * commit's check.
 */
export async function loadPlanAtToken(
  goalId: string,
  options: { now?: Date; timeZone?: string | null } = {},
): Promise<PlanContext | null> {
  const token = await db.query.plans.findFirst({
    columns: { inputVersion: true, version: true },
    where: { goalId },
  });

  const goal = token ? await db.query.goals.findFirst({ where: { id: goalId } }) : null;
  const context = goal ? await loadPlanContext({ goal, ...options }) : null;

  return context && token ? { ...context, plan: { ...context.plan, ...token } } : null;
}
