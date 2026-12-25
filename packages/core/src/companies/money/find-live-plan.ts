import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { getContractMonth } from "./contract-month";
import {
  CONTRACT_RUN_FIELDS,
  type ContractRun,
  isRunningAt,
  listContractRuns,
} from "./contract-runs";

/** By card, `month` is the one Stripe is in. A contract's is counted by `getPlanMonth`. */
export type LivePlan =
  | { id: string; month: { endsAt: Date; startsAt: Date }; provider: "stripe" }
  | { id: string; provider: "zoonk"; startsAt: Date };

type Plans = Pick<TransactionClient, "subscription">;
type Company = { organizationId: string; planName: string };
type Asked = Company & { now: Date };

/** Of two paid by card at once, the first is the one that stays. */
async function findCardPlan(
  db: Plans,
  { now, organizationId, planName }: Asked,
): Promise<LivePlan | null> {
  const plan = await db.subscription.findFirst({
    orderBy: { id: "asc" },
    select: { id: true, periodEnd: true, periodStart: true },
    where: {
      OR: [
        { status: { in: ["active", "trialing"] } },
        // A failed renewal keeps its plan for a week from the start of the unpaid month.
        {
          periodStart: { gt: new Date(now.getTime() - MS_PER_WEEK), lte: now },
          status: "past_due",
        },
      ],
      endedAt: null,
      plan: planName,
      provider: "stripe",
      referenceId: organizationId,
    },
  });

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
  const contracts = await db.subscription.findMany({
    select: CONTRACT_RUN_FIELDS,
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
