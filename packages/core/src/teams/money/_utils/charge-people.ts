import "server-only";
import { type BrandPeriod, type TransactionClient, tables } from "@zoonk/db";
import { MICROS_PER_CENT } from "../../../brands/billing/_utils/bill-amounts";
import { readPlans } from "../../../contracts/read-plans";
import { countPersonDays, toPeopleCents } from "./people-days";
import { getChargedDays } from "./plan-days";
import { type MonthStay, listStays, listTeamsBillSettings } from "./teams-bill-settings";

/** The company's own, of whoever came while this plan was on. */
export const listPlanStays = (
  stays: readonly MonthStay[],
  { closedAt, organizationId }: { closedAt: Date | null; organizationId: string },
): MonthStay[] =>
  stays.filter(
    (stay) =>
      stay.organizationId === organizationId && (closedAt === null || stay.createdAt < closedAt),
  );

export function toMonthPeople({
  days: { charged, closed, closedAt, month },
  period: { organizationId, personCents },
  stays,
}: {
  days: ReturnType<typeof getChargedDays>;
  period: BrandPeriod;
  stays: readonly MonthStay[];
}): number {
  if (personCents === null) {
    return 0;
  }

  const personDays = countPersonDays({
    closed,
    days: charged,
    stays: listPlanStays(stays, { closedAt, organizationId }).map(({ fromDay, toDay }) => ({
      from: fromDay,
      to: toDay,
    })),
  });

  return toPeopleCents({ month, personCents, personDays });
}

/**
 * Written once, under the bill's lock, so changing somebody's days later can't change a bill. It never counts
 * toward the limit, which is of AI alone.
 */
export async function chargePeople(tx: TransactionClient, period: BrandPeriod): Promise<void> {
  if (period.personCents === null) {
    return;
  }

  const now = new Date();

  const [stays, plans, [company]] = await Promise.all([
    listStays(tx, [period]),
    readPlans({ db: tx, now, organizationIds: [period.organizationId], product: "teams" }),
    listTeamsBillSettings(tx, [period.organizationId]),
  ]);

  const days = getChargedDays({
    closings: company?.closings ?? [],
    now,
    period,
    plans,
    timeZone: company?.timeZone ?? "UTC",
  });

  const cents = toMonthPeople({ days, period, stays });

  if (cents > 0) {
    await tx
      .insert(tables.brandCharges)
      .values([
        {
          amountMicros: BigInt(cents) * BigInt(MICROS_PER_CENT),
          kind: "people",
          occurredAt: period.endsAt,
          organizationId: period.organizationId,
          periodId: period.id,
          sourceKey: period.id,
        },
      ])
      .onConflictDoNothing();
  }
}
