import "server-only";
import { getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import {
  type BrandChargeWork,
  type BrandPeriod,
  type TransactionClient,
  matching,
  sum,
  tables,
} from "@zoonk/db";
import { addDays, earliest } from "@zoonk/utils/calendar-day";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { toCents, toMonthCents } from "../../../brands/billing/_utils/bill-amounts";
import { drawMissingMonths } from "../../../brands/billing/_utils/period";
import { countAiOwed } from "../../../companies/money/count-ai-owed";
import { type Card } from "../../../contracts/card";
import { type Contract, isCounted, isRunning } from "../../../contracts/contract";
import { getCountedDays } from "../../../contracts/payment-days";
import { type Plans, readPlans } from "../../../contracts/read-plans";
import { listPlanStays, toMonthPeople } from "./charge-people";
import { getChargedDays } from "./plan-days";
import { type MonthStay, listStays, listTeamsBillSettings } from "./teams-bill-settings";

/** Below this many people, what AI was for would say who used it. */
const LEAST_PEOPLE_FOR_KINDS = 5;

type AiKinds = Partial<Record<BrandChargeWork, number>>;

export type TeamMonth = {
  /** `owedCents` is what isn't inside a contract's price. */
  ai: { cents: number; kinds: AiKinds | null; owedCents: number };
  /** Days among them that a card that failed closed it, which nobody pays for. */
  closedDays: { firstDay: Date; lastDay: Date }[];
  currency: string;
  /** What was agreed for everybody and is due in these days. Zero by card, and for a price for each person. */
  fixedCents: number;
  /** The payments of it. */
  fixedIds: string[];
  /** The days it's charged for, both of them included, on the company's calendar. */
  firstDay: Date;
  id: string;
  /** Nothing closed it, and its plan is in it. */
  isNow: boolean;
  /** The card was refused on an invoice of it, and nobody paid that one since. */
  isUnpaid: boolean;
  /** What's on it, for whoever asks how much of a limit is left. Nothing was used in one nobody opened yet. */
  used: Pick<BrandPeriod, "settledMicros" | "usdRate">;
  lastDay: Date;
  organizationId: string;
  people: { cents: number; count: number };
  /** What its people's days are counted from. */
  peopleDays: Days;
  personCents: number | null;
  subscriptionId: string;
  totalCents: number;
  /** For a dollar, in its own currency. */
  usdRate: number;
};

/** Each use rounds down alone, so the cents that are left go on the largest one: of two alike, always the same. */
function splitKinds(sums: readonly { cents: number; work: BrandChargeWork }[], total: number) {
  const [largest, ...others] = sums.toSorted(
    (a, b) => b.cents - a.cents || a.work.localeCompare(b.work),
  );

  const rest = others.reduce((added, { cents }) => added + cents, 0);

  return Object.fromEntries([
    ...others.map(({ cents, work }) => [work, cents] as const),
    ...(largest ? [[largest.work, total - rest] as const] : []),
  ]) as AiKinds;
}

type AiSum = { micros: bigint; work: BrandChargeWork | null };

type Days = ReturnType<typeof getChargedDays>;

/** A bill is for the people of its last day, and a month going on, for today's. */
function countThere({
  days: { charged, closedAt },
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

  return listPlanStays(stays, { closedAt, organizationId: period.organizationId }).filter(
    ({ fromDay, toDay }) => fromDay <= day && (!toDay || toDay >= day),
  ).length;
}

/** Installments due in these days. One that came for later is on the contract's last bill, once it's cut short. */
function listFixed(contract: Contract | null, { charged, isLast }: Days): Contract["payments"] {
  return (contract?.payments ?? []).filter(
    ({ dueOn, kind }) =>
      kind === "agreed" && dueOn >= charged.from && (dueOn <= charged.to || isLast),
  );
}

/** The month its plan is in, where new work goes: by card, until Stripe says that the next one began. */
function isMonthOf(
  { card, contract }: { card: Card | null; contract: Contract | null },
  { now, period: { endsAt, startsAt } }: { now: Date; period: BrandPeriod },
): boolean {
  if (contract) {
    return isRunning(contract) && startsAt <= now && now < endsAt;
  }

  return card !== null && !card.isOver && card.periodStart?.getTime() === startsAt.getTime();
}

function toTeamMonth({
  card,
  contract,
  days,
  isUnpaid,
  now,
  people,
  period,
  sums,
}: {
  card: Card | null;
  contract: Contract | null;
  days: Days;
  isUnpaid: boolean;
  now: Date;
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

  // AI used on a card whose days another plan had goes by the day it was bought.
  const shown =
    days.charged.from <= days.charged.to
      ? days.charged
      : { from: days.month.from, to: days.month.from };

  const fixed = listFixed(contract, days);
  const fixedCents = fixed.reduce((added, { amount }) => added + amount, 0);

  return {
    ai: {
      cents: aiCents,
      kinds: people.count < LEAST_PEOPLE_FOR_KINDS ? null : splitKinds(kinds, aiCents),
      owedCents,
    },
    closedDays: days.closed.map(({ from, to }) => ({ firstDay: from, lastDay: to })),
    currency: period.currency ?? DEFAULT_CURRENCY,
    firstDay: shown.from,
    fixedCents,
    fixedIds: fixed.map(({ id }) => id),
    id: period.id,
    isNow: period.closedAt === null && isMonthOf({ card, contract }, { now, period }),
    isUnpaid,
    lastDay: shown.to,
    organizationId: period.organizationId,
    people,
    peopleDays: days,
    personCents: period.personCents,
    subscriptionId: period.subscriptionId,
    totalCents: fixedCents + people.cents + owedCents,
    usdRate: Number(period.usdRate ?? 1),
    used: period,
  };
}

/** What a company's days follow, and each time it closed and opened again. */
type Calendars = ReadonlyMap<string, { closings: readonly Date[]; timeZone: string }>;

const NO_CALENDAR = { closings: [], timeZone: "UTC" };

type Read = {
  charged: ReadonlyMap<string, bigint>;
  now: Date;
  plans: Plans;
  /** Each company's own, since our team's list reads the months of all of them. */
  stays: ReadonlyMap<string, MonthStay[]>;
  calendars: Calendars;
};

function readDaysAndPeople(
  { calendars, charged, now, plans, stays }: Read,
  period: BrandPeriod,
): { days: Days; people: TeamMonth["people"] } {
  const { closings, timeZone } = calendars.get(period.organizationId) ?? NO_CALENDAR;
  const days = getChargedDays({ closings, now, period, plans, timeZone });
  const today = getDateInTimeZone({ date: now, timeZone });
  const own = stays.get(period.organizationId) ?? [];

  const cents = period.closedAt
    ? toCents(charged.get(period.id) ?? 0n)
    : toMonthPeople({ days, period, stays: own });

  return { days, people: { cents, count: countThere({ days, period, stays: own, today }) } };
}

type Asked = {
  now: Date;
  organizationIds: readonly string[];
  /** Only the month each is in. */
  onlyNow?: boolean;
};

/** Every month they had, the ones nobody opened yet too, the newest first. */
async function readPeriods(
  tx: TransactionClient,
  { contracts, now, onlyNow = false, organizationIds }: Asked & { contracts: readonly Contract[] },
): Promise<{ calendars: Calendars; drawn: BrandPeriod[]; stored: BrandPeriod[] }> {
  const [stored, companies] = await Promise.all([
    tx.query.brandPeriods.findMany({
      where: {
        organizationId: { in: [...organizationIds] },
        ...(onlyNow && { closedAt: { isNull: true } }),
      },
    }),
    listTeamsBillSettings(tx, organizationIds),
  ]);

  const currencies = new Map(
    companies.map(({ country, currency, organizationId }) => [
      organizationId,
      currency ?? getBillCurrency(country),
    ]),
  );

  const drawn = await drawMissingMonths(tx, {
    contracts,
    currencyOf: (id) => currencies.get(id) ?? DEFAULT_CURRENCY,
    now,
    opened: stored,
  });

  return {
    calendars: new Map(companies.map((company) => [company.organizationId, company])),
    drawn,
    stored,
  };
}

/**
 * A month's people are for all its days, as if nobody else came or left, and its AI is what was used until now.
 * The newest first, without one that has no day of its own and nothing to pay, as a card's when a contract took
 * its place on the day it opened. It reads as many times for a hundred companies as for one.
 */
export async function readTeamMonths(
  tx: TransactionClient,
  asked: Asked,
): Promise<{ months: TeamMonth[]; plans: Plans }> {
  const { now, organizationIds } = asked;
  const plans = await readPlans({ db: tx, now, organizationIds, product: "teams" });
  const { contracts } = plans;
  const { calendars, drawn, stored } = await readPeriods(tx, { ...asked, contracts });
  const periodIds = stored.map(({ id }) => id);

  const periods = [...stored, ...drawn].toSorted(
    (a, b) => Number(b.startsAt) - Number(a.startsAt) || b.id.localeCompare(a.id),
  );

  const [sums, peopleLines, unpaid, stays] = await Promise.all([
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
      where: { kind: "people", periodId: { in: periodIds } },
    }),
    tx.query.brandUnpaidInvoices.findMany({
      columns: { periodId: true },
      where: { periodId: { in: periodIds } },
    }),
    listStays(tx, periods),
  ]);

  const read = {
    calendars,
    charged: new Map(peopleLines.map(({ amountMicros, periodId }) => [periodId, amountMicros])),
    now,
    plans,
    stays: Map.groupBy(stays, ({ organizationId }) => organizationId),
  };

  const contractOf = new Map(contracts.map((contract) => [contract.subscriptionId, contract]));
  const sumsOf = Map.groupBy(sums, ({ periodId }) => periodId);

  const months = periods.flatMap((period) => {
    const { days, people } = readDaysAndPeople(read, period);

    const month = toTeamMonth({
      card: plans.cards.find(({ id }) => id === period.subscriptionId) ?? null,
      contract: contractOf.get(period.subscriptionId) ?? null,
      days,
      isUnpaid: unpaid.some(({ periodId }) => periodId === period.id),
      now,
      people,
      period,
      sums: (sumsOf.get(period.id) ?? []).map(({ micros, work }) => ({
        micros: BigInt(micros ?? 0),
        work,
      })),
    });

    const isShown = month.totalCents > 0 || days.charged.from <= days.charged.to;
    return isShown && (month.isNow || !asked.onlyNow) ? [month] : [];
  });

  return { months, plans };
}

/**
 * What a contract's months that aren't on a payment yet add up to, and the day that's final: the ones that are
 * over as they were counted, and the one going on as the company's own page has it.
 */
export function countSoFar(
  contract: Contract,
  { months, today }: { months: readonly TeamMonth[]; today: Date },
): { cents: number; dueOn: Date; readyOn: Date }[] {
  const { payments, subscriptionId } = contract;

  const isAsked = (day: Date) =>
    payments.some(({ dueOn, kind }) => kind === "used" && dueOn.getTime() === day.getTime());

  const added = isCounted(contract)
    ? months.flatMap((month) => {
        const counted =
          month.subscriptionId === subscriptionId ? getCountedDays(contract, month.firstDay) : null;

        return counted && !isAsked(counted.to)
          ? [{ cents: month.people.cents + month.ai.owedCents, dueOn: counted.to }]
          : [];
      })
    : [];

  return [...Map.groupBy(added, ({ dueOn }) => dueOn.getTime())]
    .map(([due, some]) => ({
      cents: some.reduce((total, { cents }) => total + cents, 0),
      dueOn: new Date(due),
      readyOn: addDays(new Date(due), 1),
    }))
    // One that's over and added nothing has nothing to wait for.
    .filter(({ cents, dueOn }) => cents > 0 || dueOn >= today)
    .toSorted((a, b) => Number(a.dueOn) - Number(b.dueOn));
}
