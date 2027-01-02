import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type Contract, getStart } from "../../contracts/contract";
import { findPlanNow, readPlans } from "../../contracts/read-plans";
import { getContractMonth } from "./contract-month";

/** By card, `month` is the one Stripe is in. A contract's is counted by `getPlanMonth`. */
export type LivePlan =
  | { id: string; month: { endsAt: Date; startsAt: Date }; provider: "stripe" }
  | { contract: Contract; id: string; provider: "zoonk"; startsAt: Date };

/** What gives a company everything now, and whose bill is open. */
export async function findLivePlan(
  db: TransactionClient,
  {
    now,
    organizationId,
    product,
  }: { now: Date; organizationId: string; product: "brands" | "teams" },
): Promise<LivePlan | null> {
  const plans = await readPlans({ db, now, organizationIds: [organizationId], product });
  const { card, contract } = findPlanNow(plans, now);
  const startsAt = contract && getStart(contract);

  if (startsAt && contract.subscriptionId) {
    return { contract, id: contract.subscriptionId, provider: "zoonk", startsAt };
  }

  return card?.periodStart && card.periodEnd
    ? {
        id: card.id,
        month: { endsAt: card.periodEnd, startsAt: card.periodStart },
        provider: "stripe",
      }
    : null;
}

export function getPlanMonth(plan: LivePlan, now: Date): { endsAt: Date; startsAt: Date } {
  return plan.provider === "stripe"
    ? plan.month
    : getContractMonth({ now, startsAt: plan.startsAt, timeZone: plan.contract.timeZone });
}
