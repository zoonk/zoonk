import "server-only";
import { type BrandPeriod, type TransactionClient } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { MICROS_PER_CENT } from "../../../brands/billing/_utils/bill-amounts";
import { countPersonDays, toPeopleCents } from "./people-days";
import { listMonthStays } from "./teams-bill-settings";

/** The last moment the plan ran, when it ended before its month did. */
async function findEnd(tx: TransactionClient, period: BrandPeriod): Promise<Date | undefined> {
  const { canceledAt, endedAt, periodEnd, provider } = await tx.subscription.findUniqueOrThrow({
    select: { canceledAt: true, endedAt: true, periodEnd: true, provider: true },
    where: { id: period.subscriptionId },
  });

  if (provider === "stripe") {
    return endedAt ?? undefined;
  }

  // A contract stops at the first moment after its last day.
  return canceledAt && periodEnd ? new Date(periodEnd.getTime() - MS_PER_DAY) : undefined;
}

/** What the month's people cost until now, or in all once it closed. Nobody is named. */
export async function countMonthPeople(
  tx: TransactionClient,
  { period, until }: { period: BrandPeriod; until?: Date },
): Promise<{ cents: number; personDays: number }> {
  if (period.personCents === null) {
    return { cents: 0, personDays: 0 };
  }

  const stays = await listMonthStays(tx, period);

  const personDays = countPersonDays({
    month: period,
    stays: stays.map(({ fromDay, toDay }) => ({ from: fromDay, to: toDay })),
    until: until ?? (await findEnd(tx, period)),
  });

  return {
    cents: toPeopleCents({ month: period, personCents: period.personCents, personDays }),
    personDays,
  };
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
