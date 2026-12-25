import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { getContractMonth } from "./contract-month";

export type LivePlan = { endsAt: Date; id: string; provider: "stripe" | "zoonk"; startsAt: Date };

type Asked = { now: Date; organizationId: string; planName: string };

/** Of two paid by card at once, the first is the one that stays. */
async function findCardPlan(
  db: TransactionClient,
  { now, organizationId, planName }: Asked,
): Promise<LivePlan | null> {
  const plan = await db.query.subscriptions.findFirst({
    columns: { id: true, periodEnd: true, periodStart: true },
    orderBy: { id: "asc" },
    where: {
      OR: [
        { status: { in: ["active", "trialing"] } },
        {
          periodStart: { gt: new Date(now.getTime() - MS_PER_WEEK), lte: now },
          status: "past_due",
        },
      ],
      endedAt: { isNull: true },
      plan: planName,
      provider: "stripe",
      referenceId: organizationId,
    },
  });

  return plan?.periodStart && plan.periodEnd
    ? { endsAt: plan.periodEnd, id: plan.id, provider: "stripe", startsAt: plan.periodStart }
    : null;
}

/**
 * A contract goes on after its last day until our team ends it, which writes `canceledAt`, or until another one
 * starts in its place.
 */
async function findContractPlan(
  db: TransactionClient,
  { now, organizationId, planName }: Asked,
): Promise<LivePlan | null> {
  const plan = await db.query.subscriptions.findFirst({
    columns: { id: true, periodStart: true },
    orderBy: { periodStart: "desc" },
    where: {
      OR: [{ canceledAt: { isNull: true } }, { periodEnd: { gt: now } }],
      endedAt: { isNull: true },
      periodStart: { lte: now },
      plan: planName,
      provider: "zoonk",
      referenceId: organizationId,
    },
  });

  return plan?.periodStart
    ? { ...getContractMonth({ now, startsAt: plan.periodStart }), id: plan.id, provider: "zoonk" }
    : null;
}

export async function findLivePlan(db: TransactionClient, asked: Asked): Promise<LivePlan | null> {
  return (await findContractPlan(db, asked)) ?? (await findCardPlan(db, asked));
}
