import "server-only";
import { type BrandPeriod, type Subscription, type TransactionClient } from "@zoonk/db";
import { addDays, earliest, latest } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { PAUSES, type Pause, isPausedAt } from "../../../companies/money/card-pause";
import { CONTRACT_RUN_FIELDS, listContractRuns } from "../../../contracts/contract-runs";
import { type Days } from "./people-days";
import { TEAMS_PLAN } from "./teams-plan";

const PLAN_FIELDS = {
  columns: { ...CONTRACT_RUN_FIELDS.columns, endedAt: true, provider: true, referenceId: true },
} as const;

export type CompanyPlan = Pick<Subscription, keyof (typeof PLAN_FIELDS)["columns"]> & {
  /** When a card that failed closed it. */
  brandPeriods: Pause[];
};

export function listCompanyPlans(
  db: TransactionClient,
  organizationIds: readonly string[],
): Promise<CompanyPlan[]> {
  return db.query.subscriptions.findMany({
    ...PLAN_FIELDS,
    where: { plan: TEAMS_PLAN.name, referenceId: { in: [...organizationIds] } },
    with: { brandPeriods: PAUSES },
  });
}

type Period = Pick<
  BrandPeriod,
  "endsAt" | "organizationId" | "pausedAt" | "resumedAt" | "startsAt" | "subscriptionId"
>;

type ToDay = (moment: Date) => Date;

/** The last day on a card's own bill: the one it ended on, or the last of a month it finished. */
function getCardEnd({ endedAt, periodEnd }: CompanyPlan, toDay: ToDay): Date | null {
  if (!endedAt) {
    return null;
  }

  return periodEnd && endedAt >= periodEnd ? addDays(toDay(periodEnd), -1) : toDay(endedAt);
}

/** The last day an earlier card was charged for. One that ended unpaid had closed before that. */
function getLastPaidDay(card: CompanyPlan, toDay: ToDay): Date | null {
  const end = getCardEnd(card, toDay);

  const closed = card.brandPeriods.flatMap((month) =>
    month.pausedAt && card.endedAt && isPausedAt(month, card.endedAt)
      ? [addDays(toDay(month.pausedAt), -1)]
      : [],
  );

  return end && earliest(end, ...closed);
}

/** The days nobody could get in, from the one it closed on until the one before it opened again. */
function getClosedDays(
  { pausedAt, resumedAt }: Period,
  { now, to, toDay }: { now: Date; to: Date; toDay: ToDay },
): Days | null {
  if (!pausedAt || pausedAt > now) {
    return null;
  }

  const last = resumedAt ? addDays(toDay(resumedAt), -1) : to;
  const closed = { from: toDay(pausedAt), to: earliest(last, to) };
  return closed.from <= closed.to ? closed : null;
}

/** Closed days at either end are cut off, so what's left between two is all that has to be counted apart. */
function leaveOut(charged: Days, closed: Days | null): { charged: Days; closed: Days | null } {
  if (!closed) {
    return { charged, closed: null };
  }

  if (closed.to >= charged.to) {
    return { charged: { ...charged, to: addDays(closed.from, -1) }, closed: null };
  }

  return closed.from <= charged.from
    ? { charged: { ...charged, from: addDays(closed.to, 1) }, closed: null }
    : { charged, closed };
}

/**
 * A month and the days of it its plan is charged for. Every page, bill and payment counts from here, so each day
 * of a company is in one plan alone. A contract's first day is its own, whatever the card that paid before it did
 * that day, a day a card already paid isn't on the next one's bill, and days a failed card closed aren't on any.
 * `isLast` is for a contract's: no other month comes after it.
 */
export function getChargedDays({
  now,
  period,
  plans,
  timeZone,
}: {
  now: Date;
  period: Period;
  plans: readonly CompanyPlan[];
  timeZone: string;
}): { charged: Days; closed: Days | null; isLast: boolean; month: Days } {
  const toDay = (date: Date) => getDateInTimeZone({ date, timeZone });
  const month = { from: toDay(period.startsAt), to: addDays(toDay(period.endsAt), -1) };
  const own = plans.filter(({ referenceId }) => referenceId === period.organizationId);
  const plan = own.find(({ id }) => id === period.subscriptionId);
  const contracts = listContractRuns(own.filter(({ provider }) => provider === "zoonk"));

  if (plan?.provider !== "stripe") {
    const run = contracts.find(({ id }) => id === period.subscriptionId);
    // One taken back before its first day has none.
    const end = run ? run.endsAt : period.startsAt;
    const to = end ? earliest(month.to, addDays(toDay(end), -1)) : month.to;

    // One that never ran, though its first month had opened, has only that one.
    const isLast = run
      ? end !== null && end > period.startsAt && end <= period.endsAt
      : period.startsAt.getTime() === plan?.periodStart?.getTime();

    return { charged: { from: month.from, to }, closed: null, isLast, month };
  }

  const end = getCardEnd(plan, toDay);

  const contract = contracts.find(
    ({ endsAt, startsAt }) =>
      (endsAt === null || endsAt > period.startsAt) && (!end || toDay(startsAt) <= end),
  );

  const paidByCards = own
    .filter(({ endedAt, id }) => id !== plan.id && endedAt && endedAt <= period.startsAt)
    .map((card) => (card.provider === "stripe" ? getLastPaidDay(card, toDay) : null))
    .filter((day) => day !== null);

  const to = earliest(
    month.to,
    ...(end ? [end] : []),
    ...(contract ? [addDays(toDay(contract.startsAt), -1)] : []),
  );

  const from = latest(month.from, ...paidByCards.map((day) => addDays(day, 1)));

  return {
    ...leaveOut({ from, to }, getClosedDays(period, { now, to, toDay })),
    isLast: false,
    month,
  };
}
