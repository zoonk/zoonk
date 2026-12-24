import "server-only";
import { type ContractProduct, type TransactionClient, prisma } from "@zoonk/db";
import { CONTRACT_PLANS } from "./contract-terms";
import { HELD_PLAN_FIELDS, type HeldPlan, toHeldPlan } from "./plan-days";

export async function readHeldPlans({
  db = prisma,
  organizationIds,
  product,
}: {
  db?: Pick<TransactionClient, "subscription">;
  organizationIds: readonly string[];
  product: ContractProduct;
}): Promise<HeldPlan[]> {
  const rows = await db.subscription.findMany({
    orderBy: { periodStart: "desc" },
    select: HELD_PLAN_FIELDS,
    where: {
      plan: { in: [...CONTRACT_PLANS[product]] },
      referenceId: { in: [...organizationIds] },
    },
  });

  return rows.map((row) => toHeldPlan(row)).filter((plan) => plan !== null);
}
