import "server-only";
import {
  type BrandChargeWork,
  type BrandPeriod,
  type ContractPayment,
  type OrganizationContract,
  type TransactionClient,
  matching,
  sum,
  tables,
} from "@zoonk/db";
import { earliest, latest } from "@zoonk/utils/calendar-day";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { toCents, toMonthCents } from "../../../brands/billing/_utils/bill-amounts";
import { countAiOwed } from "../../../companies/money/count-ai-owed";
import { listContractDays } from "../../../contracts/contract-runs";
import { toMonthPeople } from "./charge-people";
import { type CompanyPlan, getChargedDays, listCompanyPlans } from "./plan-days";
import { type MonthStay, listStays, listTeamsBillSettings } from "./teams-bill-settings";

/** Below this many people, what AI was for would say who used it. */
const LEAST_PEOPLE_FOR_KINDS = 5;

type AiKinds = Partial<Record<BrandChargeWork, number>>;

export type TeamMonth = {
  /** `owedCents` is what isn't inside a contract's price. */
  ai: { cents: number; kinds: AiKinds | null; owedCents: number };
  /** Days among them that a card that failed closed it, which nobody pays for. */
  closedDays: { firstDay: Date; lastDay: Date } | null;
  currency: string;
  /** What was agreed for everybody and is due in these days. Zero by card, and for a price for each person. */
  fixedCents: number;
  /** The days it's charged for, both of them included, on the company's calendar. */
  firstDay: Date;
  id: string;
  lastDay: Date;
  people: { cents: number; count: number };
  personCents: number | null;
  totalCents: number;
};

/** Each use rounds down alone, so the cents that are left go on the largest one. */
function splitKinds(sums: readonly { cents: number; work: BrandChargeWork }[], total: number) {
  const [largest, ...others] = sums.toSorted((a, b) => b.cents - a.cents);
  const rest = others.reduce((added, { cents }) => added + cents, 0);

  return Object.fromEntries([
    ...others.map(({ cents, work }) => [work, cents] as const),
    ...(largest ? [[largest.work, total - rest] as const] : []),
  ]) as AiKinds;
}

type AiSum = { micros: bigint; work: BrandChargeWork | null };

type Contract = Pick<OrganizationContract, "aiInside" | "aiInsideUpTo"> & {
  payments: Pick<ContractPayment, "amount" | "dueOn" | "extra" | "paidOn">[];
};

type Days = ReturnType<typeof getChargedDays>;

/** A bill is for the people of its last day, and a month going on, for today's. */
function countThere({
  days: { charged },
  period,
  stays,
  today,
}: {
  days: Days;
  period: BrandPeriod;
  stays: readonly MonthStay[];
  today: Date;
}): number {
  const day = earliest(charged.to, today);

  return stays.filter(
    ({ fromDay, organizationId, toDay }) =>
      organizationId === period.organizationId && fromDay <= day && (!toDay || toDay >= day),
  ).length;
}

/**
 * What months added is already on them, so an installment is the rest of its payment. One that came before a
 * contract was cut short was for later, and is on its last bill.
 */
function sumFixed(contract: Contract | null, { charged, isLast }: Days): number {
  const due = contract?.payments.filter(
    ({ dueOn, paidOn }) =>
      dueOn >= charged.from && (dueOn <= charged.to || (isLast && paidOn !== null)),
  );

  return (due ?? []).reduce(
    (added, { amount, extra }) => added + Number((amount ?? extra) - extra),
    0,
  );
}

function toTeamMonth({
  contract,
  days,
  people,
  period,
  sums,
}: {
  contract: Contract | null;
  days: Days;
  people: TeamMonth["people"];
  period: BrandPeriod;
  sums: readonly AiSum[];
}): TeamMonth {
  const aiCents = toMonthCents(
    sums.reduce((total, { micros }) => total + micros, 0n),
    period,
  );

  const kinds = sums.flatMap(({ micros, work }) =>
    work ? [{ cents: toMonthCents(micros, period), work }] : [],
  );

  const owedCents = countAiOwed(aiCents, contract);
  const fixedCents = sumFixed(contract, days);

  return {
    ai: {
      cents: aiCents,
      kinds: people.count < LEAST_PEOPLE_FOR_KINDS ? null : splitKinds(kinds, aiCents),
      owedCents,
    },
    closedDays: days.closed && { firstDay: days.closed.from, lastDay: days.closed.to },
    currency: period.currency ?? DEFAULT_CURRENCY,
    firstDay: days.charged.from,
    fixedCents,
    id: period.id,
    lastDay: latest(days.charged.from, days.charged.to),
    people,
    personCents: period.personCents,
    totalCents: fixedCents + people.cents + owedCents,
  };
}

type Read = {
  charged: ReadonlyMap<string, bigint>;
  now: Date;
  plans: readonly CompanyPlan[];
  stays: readonly MonthStay[];
  zones: ReadonlyMap<string, string>;
};

function readDaysAndPeople(
  { charged, now, plans, stays, zones }: Read,
  period: BrandPeriod,
): { days: Days; people: TeamMonth["people"] } {
  const timeZone = zones.get(period.organizationId) ?? "UTC";
  const days = getChargedDays({ now, period, plans, timeZone });
  const today = getDateInTimeZone({ date: now, timeZone });

  const cents = period.closedAt
    ? toCents(charged.get(period.id) ?? 0n)
    : toMonthPeople({ days, period, stays });

  return { days, people: { cents, count: countThere({ days, period, stays, today }) } };
}

/**
 * A month's people are for all its days, as if nobody else came or left, and its AI is what was used until now.
 * In the order they were asked for, without one that has no day of its own and nothing to pay, as a card's when
 * a contract took its place on the day it opened. It reads as many times for a hundred as for one.
 */
export async function readTeamMonths(
  tx: TransactionClient,
  { now, periods }: { now: Date; periods: readonly BrandPeriod[] },
): Promise<TeamMonth[]> {
  const periodIds = periods.map(({ id }) => id);
  const organizationIds = [...new Set(periods.map(({ organizationId }) => organizationId))];
  const subscriptionIds = [...new Set(periods.map(({ subscriptionId }) => subscriptionId))];

  const [sums, peopleLines, stays, plans, companies, contracts] = await Promise.all([
    tx
      .select({
        micros: sum(tables.brandCharges.amountMicros),
        periodId: tables.brandCharges.periodId,
        work: tables.brandCharges.work,
      })
      .from(tables.brandCharges)
      .where(matching.brandCharges({ kind: "ai", periodId: { in: periodIds } }))
      .groupBy(tables.brandCharges.periodId, tables.brandCharges.work),
    tx.query.brandCharges.findMany({
      columns: { amountMicros: true, periodId: true },
      where: { kind: "people", periodId: { in: [...periodIds] } },
    }),
    listStays(tx, periods),
    listCompanyPlans(tx, organizationIds),
    listTeamsBillSettings(tx, organizationIds),
    tx.query.organizationContracts.findMany({
      columns: { aiInside: true, aiInsideUpTo: true, subscriptionId: true },
      where: { subscriptionId: { in: [...subscriptionIds] } },
      with: { payments: { columns: { amount: true, dueOn: true, extra: true, paidOn: true } } },
    }),
  ]);

  const read = {
    charged: new Map(peopleLines.map(({ amountMicros, periodId }) => [periodId, amountMicros])),
    now,
    plans,
    stays,
    zones: new Map(companies.map(({ organizationId, timeZone }) => [organizationId, timeZone])),
  };

  const contractOf = new Map(contracts.map((contract) => [contract.subscriptionId, contract]));
  const sumsOf = Map.groupBy(sums, ({ periodId }) => periodId);

  return periods.flatMap((period) => {
    const { days, people } = readDaysAndPeople(read, period);

    const month = toTeamMonth({
      contract: contractOf.get(period.subscriptionId) ?? null,
      days,
      people,
      period,
      sums: (sumsOf.get(period.id) ?? []).map(({ micros, work }) => ({
        micros: BigInt(micros ?? 0),
        work,
      })),
    });

    return month.totalCents > 0 || days.charged.from <= days.charged.to ? [month] : [];
  });
}

/** What came for a contract that never started, which has no month to be on: a bill of the day it came. */
export async function readPaidBeforeStart(
  tx: TransactionClient,
  organizationId: string,
): Promise<TeamMonth[]> {
  const contracts = await tx.query.organizationContracts.findMany({
    where: { organizationId, product: "teams", state: "agreed" },
    with: {
      payments: { where: { amount: { isNotNull: true }, paidOn: { isNotNull: true } } },
      subscription: { columns: {}, with: { brandPeriods: { columns: { id: true }, limit: 1 } } },
    },
  });

  const started = new Set(listContractDays(contracts).map(({ id }) => id));

  return contracts
    .filter(
      ({ subscription, subscriptionId }) =>
        subscriptionId !== null &&
        !started.has(subscriptionId) &&
        subscription?.brandPeriods.length === 0,
    )
    .flatMap(({ currency, payments }) =>
      payments.flatMap(({ amount, id, paidOn }) =>
        paidOn
          ? [
              {
                ai: { cents: 0, kinds: null, owedCents: 0 },
                closedDays: null,
                currency: (currency ?? DEFAULT_CURRENCY).toLowerCase(),
                firstDay: paidOn,
                fixedCents: Number(amount),
                id,
                lastDay: paidOn,
                people: { cents: 0, count: 0 },
                personCents: null,
                totalCents: Number(amount),
              },
            ]
          : [],
      ),
    );
}
