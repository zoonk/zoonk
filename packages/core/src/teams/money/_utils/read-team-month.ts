import "server-only";
import { type BrandChargeWork, type BrandPeriod, type TransactionClient } from "@zoonk/db";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { toCents, toMonthCents } from "../../../brands/billing/_utils/bill-amounts";
import { countAiOwed } from "../../../companies/money/count-ai-owed";
import { countMonthPeople } from "./charge-people";
import { listMonthStays } from "./teams-bill-settings";

/** Below this many people, what AI was for would say who used it. */
const LEAST_PEOPLE_FOR_KINDS = 5;

export type AiKinds = Partial<Record<BrandChargeWork, number>>;

export type TeamMonth = {
  ai: {
    cents: number;
    /** Cents of each use, which add up to `cents`. Null below five people. */
    kinds: AiKinds | null;
  };
  currency: string;
  endsAt: Date;
  id: string;
  /** Whoever is there now, or on the last day of a month that closed. */
  people: { cents: number; count: number };
  /** Null when a contract has one amount for everybody. */
  personCents: number | null;
  startsAt: Date;
  /** What it adds to what the company pays: its people, and the AI that isn't inside a contract's price. */
  totalCents: number;
};

/** Each use rounds down alone, so the cents that are left go on the largest one. */
function splitKinds(sums: readonly { cents: number; work: BrandChargeWork }[], total: number) {
  const [largest, ...others] = sums.toSorted((a, b) => b.cents - a.cents);
  const rest = others.reduce((sum, { cents }) => sum + cents, 0);

  return Object.fromEntries([
    ...others.map(({ cents, work }) => [work, cents] as const),
    ...(largest ? [[largest.work, total - rest] as const] : []),
  ]) as AiKinds;
}

async function readPeople(
  tx: TransactionClient,
  { now, period }: { now: Date; period: BrandPeriod },
) {
  const day = period.closedAt
    ? toUTCMidnight(new Date(period.endsAt.getTime() - MS_PER_DAY))
    : toUTCMidnight(now);

  const stays = await listMonthStays(tx, period);
  const there = stays.filter(({ fromDay, toDay }) => fromDay <= day && (!toDay || toDay >= day));

  if (period.closedAt) {
    const line = await tx.brandCharge.findFirst({
      select: { amountMicros: true },
      where: { kind: "people", periodId: period.id },
    });

    return { cents: toCents(line?.amountMicros ?? 0n), count: there.length };
  }

  const { cents } = await countMonthPeople(tx, { period });
  return { cents, count: there.length };
}

/**
 * A month as every page shows it: the bill, what AI cost, and our Admin. Its people are for the whole month, as if
 * nobody else came or left, and its AI is what was used until now.
 */
export async function readTeamMonth(
  tx: TransactionClient,
  { now, period }: { now: Date; period: BrandPeriod },
): Promise<TeamMonth> {
  const [sums, people, contract] = await Promise.all([
    tx.brandCharge.groupBy({
      _sum: { amountMicros: true },
      by: ["work"],
      where: { kind: "ai", periodId: period.id },
    }),
    readPeople(tx, { now, period }),
    tx.organizationContract.findUnique({
      select: { aiInside: true, aiInsideUpTo: true },
      where: { subscriptionId: period.subscriptionId },
    }),
  ]);

  const micros = sums.reduce((sum, { _sum }) => sum + (_sum.amountMicros ?? 0n), 0n);
  const aiCents = toMonthCents(micros, period);

  const kinds = sums.flatMap(({ _sum, work }) =>
    work ? [{ cents: toMonthCents(_sum.amountMicros ?? 0n, period), work }] : [],
  );

  return {
    ai: {
      cents: aiCents,
      kinds: people.count < LEAST_PEOPLE_FOR_KINDS ? null : splitKinds(kinds, aiCents),
    },
    currency: period.currency ?? DEFAULT_CURRENCY,
    endsAt: period.endsAt,
    id: period.id,
    people,
    personCents: period.personCents,
    startsAt: period.startsAt,
    totalCents: people.cents + countAiOwed(aiCents, contract),
  };
}
