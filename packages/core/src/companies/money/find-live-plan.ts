import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { getContractMonth } from "./contract-month";

export type LivePlan = {
  endsAt: Date;
  id: string;
  /** By card, or agreed with our team. */
  provider: "stripe" | "zoonk";
  startsAt: Date;
};

type Asked = { now: Date; organizationId: string; planName: string };

/** Of two paid by card at once, the first is the one that stays. */
async function findCardPlan(
  db: Pick<TransactionClient, "subscription">,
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
    ? { endsAt: plan.periodEnd, id: plan.id, provider: "stripe", startsAt: plan.periodStart }
    : null;
}

/**
 * A contract goes on after its last day until our team ends it, which writes `canceledAt`, or until another one
 * starts in its place.
 */
async function findContractPlan(
  db: Pick<TransactionClient, "subscription">,
  { now, organizationId, planName }: Asked,
): Promise<LivePlan | null> {
  const plan = await db.subscription.findFirst({
    orderBy: { periodStart: "desc" },
    select: { canceledAt: true, id: true, periodEnd: true, periodStart: true },
    where: {
      OR: [{ canceledAt: null }, { periodEnd: { gt: now } }],
      endedAt: null,
      periodStart: { lte: now },
      plan: planName,
      provider: "zoonk",
      referenceId: organizationId,
    },
  });

  if (!plan?.periodStart) {
    return null;
  }

  const month = getContractMonth({ now, startsAt: plan.periodStart });
  const isEnding = plan.canceledAt && plan.periodEnd && plan.periodEnd < month.endsAt;

  return {
    endsAt: isEnding && plan.periodEnd ? plan.periodEnd : month.endsAt,
    id: plan.id,
    provider: "zoonk",
    startsAt: month.startsAt,
  };
}

/** The plan a company has now, and the month of it that's running. */
export async function findLivePlan(
  db: Pick<TransactionClient, "subscription">,
  asked: Asked,
): Promise<LivePlan | null> {
  return (await findContractPlan(db, asked)) ?? (await findCardPlan(db, asked));
}
