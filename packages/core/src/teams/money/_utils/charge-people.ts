import "server-only";
import { type BrandPeriod, type Subscription, type TransactionClient } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { MICROS_PER_CENT } from "../../../brands/billing/_utils/bill-amounts";
import { countPersonDays, toPeopleCents } from "./people-days";
import { type MonthStay, listStays, pickMonthStays } from "./teams-bill-settings";
import { TEAMS_PLAN } from "./teams-plan";

type Plan = Pick<Subscription, "canceledAt" | "endedAt" | "periodEnd" | "provider">;

export const PLAN_END = {
  canceledAt: true,
  endedAt: true,
  periodEnd: true,
  provider: true,
} as const satisfies Record<keyof Plan, true>;

/** The last moment the plan ran, when it ended before its month did. */
function getEnd({ canceledAt, endedAt, periodEnd, provider }: Plan): Date | undefined {
  if (provider === "stripe") {
    return endedAt ?? undefined;
  }

  // A contract stops at the first moment after its last day.
  return canceledAt && periodEnd ? new Date(periodEnd.getTime() - MS_PER_DAY) : undefined;
}

/** What a month's people cost until now, or in all once it closed. */
export function toMonthPeople({
  period,
  plan,
  stays,
}: {
  period: BrandPeriod;
  plan: Plan;
  stays: readonly MonthStay[];
}): { cents: number; personDays: number } {
  const { personCents } = period;

  if (personCents === null) {
    return { cents: 0, personDays: 0 };
  }

  const personDays = countPersonDays({
    month: period,
    stays: stays.map(({ fromDay, toDay }) => ({ from: fromDay, to: toDay })),
    until: getEnd(plan),
  });

  return { cents: toPeopleCents({ month: period, personCents, personDays }), personDays };
}

/** A card's plan stops the moment a contract starts, whose first day is that one: it's on the contract alone. */
async function readPlan(tx: TransactionClient, period: BrandPeriod): Promise<Plan> {
  const plan = await tx.subscription.findUniqueOrThrow({
    select: PLAN_END,
    where: { id: period.subscriptionId },
  });

  const { endedAt, provider } = plan;

  const contract =
    provider === "stripe" && endedAt
      ? await tx.subscription.findFirst({
          select: { periodStart: true },
          where: {
            OR: [{ periodEnd: null }, { periodEnd: { gt: endedAt } }],
            periodStart: { gt: period.startsAt, lte: endedAt },
            plan: TEAMS_PLAN.name,
            provider: "zoonk",
            referenceId: period.organizationId,
          },
        })
      : null;

  return contract?.periodStart
    ? { ...plan, endedAt: new Date(contract.periodStart.getTime() - MS_PER_DAY) }
    : plan;
}

/** The same, read for one month. Nobody is named. */
async function countMonthPeople(
  tx: TransactionClient,
  { period }: { period: BrandPeriod },
): Promise<{ cents: number; personDays: number }> {
  const [stays, plan] = await Promise.all([listStays(tx, [period]), readPlan(tx, period)]);
  return toMonthPeople({ period, plan, stays: pickMonthStays(stays, period) });
}

/**
 * The one line for a closed month's people. Written once, under the bill's lock, so changing somebody's days later
 * can't change a bill. It never counts toward the limit, which is of AI alone.
 */
export async function chargePeople(tx: TransactionClient, period: BrandPeriod): Promise<void> {
  const { cents } = await countMonthPeople(tx, { period });

  if (cents > 0) {
    await tx.brandCharge.createMany({
      data: [
        {
          amountMicros: BigInt(cents) * BigInt(MICROS_PER_CENT),
          kind: "people",
          occurredAt: period.endsAt,
          organizationId: period.organizationId,
          periodId: period.id,
          sourceKey: period.id,
        },
      ],
      skipDuplicates: true,
    });
  }
}
