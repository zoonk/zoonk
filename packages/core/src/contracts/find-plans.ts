import "server-only";
import { type ContractProduct, db, type TransactionClient } from "@zoonk/db";
import { CONTRACT_PLANS } from "./contract-terms";
import { HELD_PLAN_FIELDS, type HeldPlan, toHeldPlan } from "./plan-days";

export async function readHeldPlans({
  db: client = db,
  organizationIds,
  product,
}: {
  db?: TransactionClient;
  organizationIds: readonly string[];
  product: ContractProduct;
}): Promise<HeldPlan[]> {
  const rows = await client.query.subscriptions.findMany({
    ...HELD_PLAN_FIELDS,
    orderBy: { periodStart: "desc" },
    where: {
      plan: { in: [...CONTRACT_PLANS[product]] },
      referenceId: { in: [...organizationIds] },
    },
  });

  return rows.map((row) => toHeldPlan(row)).filter((plan) => plan !== null);
}
