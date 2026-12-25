import "server-only";
import { type BrandPeriod, type Subscription, type TransactionClient } from "@zoonk/db";
import { addDays, earliest, latest } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { PAUSES, type Pause, isPausedAt } from "../../../companies/money/card-pause";
import { type Contract } from "../../../contracts/contract";
import { readContracts } from "../../../contracts/read-contracts";
import { type Days } from "./people-days";
import { TEAMS_PLAN } from "./teams-plan";

const CARD_FIELDS = {
  columns: { endedAt: true, id: true, periodEnd: true, referenceId: true },
} as const;

type Card = Pick<Subscription, keyof (typeof CARD_FIELDS)["columns"]> & {
  /** When a card that failed closed it. */
  brandPeriods: Pause[];
};

export type CompanyPlans = { cards: Card[]; contracts: Contract[] };

export async function listCompanyPlans(
  db: TransactionClient,
  { now, organizationIds }: { now: Date; organizationIds: readonly string[] },
): Promise<CompanyPlans> {
  const [cards, contracts] = await Promise.all([
    db.query.subscriptions.findMany({
      ...CARD_FIELDS,
      where: {
        plan: TEAMS_PLAN.name,
        provider: "stripe",
        referenceId: { in: [...organizationIds] },
      },
      with: { brandPeriods: PAUSES },
    }),
    readContracts({ db, now, organizationIds, product: "teams" }),
  ]);

  return { cards, contracts };
}

type Period = Pick<
  BrandPeriod,
  "endsAt" | "organizationId" | "pausedAt" | "resumedAt" | "startsAt" | "subscriptionId"
>;

type ToDay = (moment: Date) => Date;

/** The last day on a card's own bill: the one it ended on, or the last of a month it finished. */
function getCardEnd({ endedAt, periodEnd }: Card, toDay: ToDay): Date | null {
  if (!endedAt) {
    return null;
  }

  return periodEnd && endedAt >= periodEnd ? addDays(toDay(periodEnd), -1) : toDay(endedAt);
}

/** The last day an earlier card was charged for. One that ended unpaid had closed before that. */
function getLastPaidDay(card: Card, toDay: ToDay): Date | null {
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
  plans: { cards, contracts },
  timeZone,
}: {
  now: Date;
  period: Period;
  plans: CompanyPlans;
  timeZone: string;
}): { charged: Days; closed: Days | null; isLast: boolean; month: Days } {
  const toDay = (date: Date) => getDateInTimeZone({ date, timeZone });
  const { organizationId, subscriptionId } = period;
  const month = { from: toDay(period.startsAt), to: addDays(toDay(period.endsAt), -1) };
  const contract = contracts.find((one) => one.subscriptionId === subscriptionId);

  if (contract) {
    const { stopsOn } = contract;
    const isLast = stopsOn !== null && stopsOn <= month.to;
    return { charged: { ...month, to: isLast ? stopsOn : month.to }, closed: null, isLast, month };
  }

  const own = cards.filter(({ referenceId }) => referenceId === organizationId);
  const card = own.find(({ id }) => id === subscriptionId);
  const end = card ? getCardEnd(card, toDay) : null;

  // Whatever starts first after this month began. One before it that's over took none of its days.
  const starts = contracts.flatMap(({ startsOn, state, stopsOn, ...one }) =>
    one.organizationId === organizationId &&
    state === "agreed" &&
    startsOn &&
    (stopsOn === null || stopsOn >= month.from)
      ? [startsOn]
      : [],
  );

  const paidByCards = own
    .filter(({ endedAt, id }) => id !== subscriptionId && endedAt && endedAt <= period.startsAt)
    .map((other) => getLastPaidDay(other, toDay))
    .filter((day) => day !== null);

  const to = earliest(
    month.to,
    ...(end ? [end] : []),
    ...starts.filter((day) => !end || day <= end).map((day) => addDays(day, -1)),
  );

  const from = latest(month.from, ...paidByCards.map((day) => addDays(day, 1)));

  return {
    ...leaveOut({ from, to }, getClosedDays(period, { now, to, toDay })),
    isLast: false,
    month,
  };
}
