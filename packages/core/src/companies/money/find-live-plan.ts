import "server-only";
import { type TransactionClient } from "@zoonk/db";
import {
  CONTRACT_RUN_FIELDS,
  type ContractRun,
  isRunningAt,
  listContractRuns,
} from "../../contracts/contract-runs";
import { PAUSES, isPausedAt } from "./card-pause";
import { getContractMonth } from "./contract-month";

/** By card, `month` is the one Stripe is in. A contract's is counted by `getPlanMonth`. */
export type LivePlan =
  | { id: string; month: { endsAt: Date; startsAt: Date }; provider: "stripe" }
  | { id: string; provider: "zoonk"; startsAt: Date };

type Plans = TransactionClient;
type Company = { organizationId: string; planName: string };
type Asked = Company & { now: Date };

/** One that failed goes on until `pauseCard` closes it. Of two at once, the first is the one that stays. */
async function findCardPlan(
  db: Plans,
  { now, organizationId, planName }: Asked,
): Promise<LivePlan | null> {
  const plans = await db.query.subscriptions.findMany({
    columns: { id: true, periodEnd: true, periodStart: true },
    orderBy: { id: "asc" },
    where: {
      endedAt: { isNull: true },
      plan: planName,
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

export async function readContractRuns(
  db: Plans,
  { organizationId, planName }: Company,
): Promise<ContractRun[]> {
  const contracts = await db.query.subscriptions.findMany({
    ...CONTRACT_RUN_FIELDS,
    where: { plan: planName, provider: "zoonk", referenceId: organizationId },
  });

  return listContractRuns(contracts);
}

/** A contract comes before a card, which it ends. */
export async function findLivePlan(db: Plans, asked: Asked): Promise<LivePlan | null> {
  const runs = await readContractRuns(db, asked);
  const run = runs.find((one) => isRunningAt(one, asked.now));

  return run ? { id: run.id, provider: "zoonk", startsAt: run.startsAt } : findCardPlan(db, asked);
}

export function getPlanMonth(
  plan: LivePlan,
  { now, timeZone }: { now: Date; timeZone: string },
): { endsAt: Date; startsAt: Date } {
  return plan.provider === "stripe"
    ? plan.month
    : getContractMonth({ now, startsAt: plan.startsAt, timeZone });
}
