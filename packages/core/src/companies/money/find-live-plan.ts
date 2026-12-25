import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type Contract, getStart, isRunning } from "../../contracts/contract";
import { CONTRACT_PLANS } from "../../contracts/contract-terms";
import { readContracts } from "../../contracts/read-contracts";
import { PAUSES, isPausedAt } from "./card-pause";
import { getContractMonth } from "./contract-month";

/** By card, `month` is the one Stripe is in. A contract's is counted by `getPlanMonth`. */
export type LivePlan =
  | { id: string; month: { endsAt: Date; startsAt: Date }; provider: "stripe" }
  | { contract: Contract; id: string; provider: "zoonk"; startsAt: Date };

type Asked = { now: Date; organizationId: string; product: "brands" | "teams" };

/** One that failed goes on until `pauseCard` closes it. Of two at once, the first is the one that stays. */
async function findCardPlan(
  db: TransactionClient,
  { now, organizationId, product }: Asked,
): Promise<LivePlan | null> {
  const plans = await db.query.subscriptions.findMany({
    columns: { id: true, periodEnd: true, periodStart: true },
    orderBy: { id: "asc" },
    where: {
      endedAt: { isNull: true },
      plan: { in: [...CONTRACT_PLANS[product]] },
      provider: "stripe",
      referenceId: organizationId,
      status: { in: ["active", "past_due", "trialing", "unpaid"] },
    },
    with: { brandPeriods: PAUSES },
  });

  const plan = plans.find(
    ({ brandPeriods }) => !brandPeriods.some((month) => isPausedAt(month, now)),
  );

  return plan?.periodStart && plan.periodEnd
    ? {
        id: plan.id,
        month: { endsAt: plan.periodEnd, startsAt: plan.periodStart },
        provider: "stripe",
      }
    : null;
}

function toLiveContract(contract: Contract | undefined): LivePlan | null {
  const startsAt = contract && getStart(contract);

  return startsAt && contract.subscriptionId
    ? { contract, id: contract.subscriptionId, provider: "zoonk", startsAt }
    : null;
}

/** A contract comes before a card, which it ends. */
export async function findLivePlan(db: TransactionClient, asked: Asked): Promise<LivePlan | null> {
  const { now, organizationId, product } = asked;
  const contracts = await readContracts({ db, now, organizationIds: [organizationId], product });
  const running = toLiveContract(contracts.find((contract) => isRunning(contract)));
  return running ?? findCardPlan(db, asked);
}

export function getPlanMonth(plan: LivePlan, now: Date): { endsAt: Date; startsAt: Date } {
  return plan.provider === "stripe"
    ? plan.month
    : getContractMonth({ now, startsAt: plan.startsAt, timeZone: plan.contract.timeZone });
}
