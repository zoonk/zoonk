import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { parsePlanPhases } from "../../plans/planner/plan-state";
import { getFinalStretchStart } from "./final-stretch-rules";

export async function loadFinalStretchStart(
  goalId: string | null,
  client: TransactionClient = prisma,
): Promise<Date | null> {
  const plan = goalId
    ? await client.plan.findUnique({ select: { phases: true }, where: { goalId } })
    : null;

  return getFinalStretchStart(parsePlanPhases(plan?.phases));
}
