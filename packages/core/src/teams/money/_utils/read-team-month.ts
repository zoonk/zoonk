import "server-only";
import { type BrandChargeWork, type BrandPeriod, type TransactionClient } from "@zoonk/db";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { toCents, toMonthCents } from "../../../brands/billing/_utils/bill-amounts";
import { countAiOwed } from "../../../companies/money/count-ai-owed";
import { PLAN_END, toMonthPeople } from "./charge-people";
import { type MonthStay, listStays, pickMonthStays } from "./teams-bill-settings";

/** Below this many people, what AI was for would say who used it. */
const LEAST_PEOPLE_FOR_KINDS = 5;

type AiKinds = Partial<Record<BrandChargeWork, number>>;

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

type Read = {
  /** What the months that closed charged for their people, by month. */
  charged: ReadonlyMap<string, bigint>;
  plan: Parameters<typeof toMonthPeople>[0]["plan"];
  stays: readonly MonthStay[];
};

function toPeople({
  charged,
  now,
  period,
  plan,
  stays,
}: Read & { now: Date; period: BrandPeriod }) {
  const day = period.closedAt
    ? toUTCMidnight(new Date(period.endsAt.getTime() - MS_PER_DAY))
    : toUTCMidnight(now);

  const mine = pickMonthStays(stays, period);
  const there = mine.filter(({ fromDay, toDay }) => fromDay <= day && (!toDay || toDay >= day));

  return {
    cents: period.closedAt
      ? toCents(charged.get(period.id) ?? 0n)
      : toMonthPeople({ period, plan, stays: mine }).cents,
    count: there.length,
  };
}

type AiSum = { micros: bigint; work: BrandChargeWork | null };

function toTeamMonth({
  contract,
  people,
  period,
  sums,
}: {
  contract: Parameters<typeof countAiOwed>[1];
  people: TeamMonth["people"];
  period: BrandPeriod;
  sums: readonly AiSum[];
}): TeamMonth {
  const aiCents = toMonthCents(
    sums.reduce((sum, { micros }) => sum + micros, 0n),
    period,
  );

  const kinds = sums.flatMap(({ micros, work }) =>
    work ? [{ cents: toMonthCents(micros, period), work }] : [],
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

/**
 * Months as every page shows them: the bill, what AI cost, and our Admin. A month's people are for the whole of it,
 * as if nobody else came or left, and its AI is what was used until now. In the order they were asked for, and it
 * reads as many times for a hundred as for one.
 */
export async function readTeamMonths(
  tx: TransactionClient,
  { now, periods }: { now: Date; periods: readonly BrandPeriod[] },
): Promise<TeamMonth[]> {
  const periodIds = periods.map(({ id }) => id);
  const subscriptionIds = [...new Set(periods.map(({ subscriptionId }) => subscriptionId))];

  const [sums, peopleLines, stays, plans, contracts] = await Promise.all([
    tx.brandCharge.groupBy({
      _sum: { amountMicros: true },
      by: ["periodId", "work"],
      where: { kind: "ai", periodId: { in: periodIds } },
    }),
    tx.brandCharge.findMany({
      select: { amountMicros: true, periodId: true },
      where: { kind: "people", periodId: { in: periodIds } },
    }),
    listStays(tx, periods),
    tx.subscription.findMany({
      select: { ...PLAN_END, id: true },
      where: { id: { in: subscriptionIds } },
    }),
    tx.organizationContract.findMany({
      select: { aiInside: true, aiInsideUpTo: true, subscriptionId: true },
      where: { subscriptionId: { in: subscriptionIds } },
    }),
  ]);

  const charged = new Map(
    peopleLines.map(({ amountMicros, periodId }) => [periodId, amountMicros]),
  );

  const planOf = new Map(plans.map((plan) => [plan.id, plan]));
  const contractOf = new Map(contracts.map((contract) => [contract.subscriptionId, contract]));
  const sumsOf = Map.groupBy(sums, ({ periodId }) => periodId);

  return periods.flatMap((period) => {
    const plan = planOf.get(period.subscriptionId);

    // A month can't outlive its plan's row.
    return plan
      ? [
          toTeamMonth({
            contract: contractOf.get(period.subscriptionId) ?? null,
            people: toPeople({ charged, now, period, plan, stays }),
            period,
            sums: (sumsOf.get(period.id) ?? []).map(({ _sum, work }) => ({
              micros: _sum.amountMicros ?? 0n,
              work,
            })),
          }),
        ]
      : [];
  });
}
