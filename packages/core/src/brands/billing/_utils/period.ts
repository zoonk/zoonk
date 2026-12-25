import "server-only";
import { type BrandPeriod, type Filter, type TransactionClient, foundRow, tables } from "@zoonk/db";
import { addMonths } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { listContractMonths } from "../../../companies/money/contract-month";
import { findLivePlan, getPlanMonth } from "../../../companies/money/find-live-plan";
import {
  readCardPrice,
  readNewestRate,
  readPersonCents,
} from "../../../companies/money/month-money";
import { type Card } from "../../../contracts/card";
import { type Contract, getPersonPrice } from "../../../contracts/contract";
import { readContracts } from "../../../contracts/read-contracts";
import { findBrandSubscription } from "../../sites/subscription";
import { type BillTerms, readBillTerms } from "./bill-terms";

type Opening = {
  now: Date;
  organizationId: string;
  /** What a person costs, when the plan just said it. */
  personCents?: number;
};

async function openTeamPeriod(
  tx: TransactionClient,
  { now, organizationId, personCents: agreed, terms }: Opening & { terms: BillTerms },
): Promise<BrandPeriod | null> {
  const { currency, product } = terms;
  const plan = await findLivePlan(tx, { now, organizationId, product });

  if (!plan) {
    return null;
  }

  const { id: subscriptionId } = plan;
  const { endsAt, startsAt } = getPlanMonth(plan, now);
  const where = { startsAt: { eq: startsAt }, subscriptionId } satisfies Filter<"brandPeriods">;
  const opened = await tx.query.brandPeriods.findFirst({ where });

  if (opened) {
    return opened.closedAt ? null : opened;
  }

  const [usdRate, personCents] = await Promise.all([
    readNewestRate(tx, currency),
    readPersonCents(tx, { agreed, plan }),
  ]);

  const [made] = await tx
    .insert(tables.brandPeriods)
    .values({ currency, endsAt, organizationId, personCents, startsAt, subscriptionId, usdRate })
    .onConflictDoNothing({
      target: [tables.brandPeriods.subscriptionId, tables.brandPeriods.startsAt],
    })
    .returning();

  return made ?? foundRow(await tx.query.brandPeriods.findFirst({ where }));
}

/** The bill new work goes on: the live plan's period, made the first time it's needed. */
export async function openPeriod(
  tx: TransactionClient,
  opening: Opening,
): Promise<BrandPeriod | null> {
  const { now, organizationId } = opening;
  const terms = await readBillTerms(tx, organizationId);

  if (terms.product === "teams") {
    return openTeamPeriod(tx, { ...opening, terms });
  }

  const subscription = await findBrandSubscription({ db: tx, now, organizationId });

  if (!subscription?.periodStart || !subscription.periodEnd) {
    return null;
  }

  const { periodEnd: endsAt, periodStart: startsAt } = subscription;

  const [made] = await tx
    .insert(tables.brandPeriods)
    .values({ endsAt, organizationId, startsAt, subscriptionId: subscription.id })
    .onConflictDoNothing({
      target: [tables.brandPeriods.subscriptionId, tables.brandPeriods.startsAt],
    })
    .returning();

  const period =
    made ??
    foundRow(
      await tx.query.brandPeriods.findFirst({
        where: { startsAt: { eq: startsAt }, subscriptionId: subscription.id },
      }),
    );

  return period.closedAt ? null : period;
}

type Opened = Pick<BrandPeriod, "startsAt" | "subscriptionId">;

function keyOf({ startsAt, subscriptionId }: Opened): string {
  return `${subscriptionId}:${startsAt.getTime()}`;
}

function listMissing({
  contracts,
  now,
  opened,
}: {
  contracts: readonly Contract[];
  now: Date;
  opened: readonly Opened[];
}) {
  const known = new Set(opened.map((one) => keyOf(one)));

  return contracts
    .flatMap((contract) => listContractMonths(contract, now))
    .filter((month) => !known.has(keyOf(month)));
}

/**
 * Every month a Teams company's contracts had until now, so one whose first day already passed when our team
 * gave it, or that began and ended while our hourly job was down, is charged for all its days.
 */
export async function openContractMonths(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<void> {
  const { currency } = await readBillTerms(tx, organizationId);
  const organizationIds = [organizationId];

  const [contracts, opened] = await Promise.all([
    readContracts({ db: tx, now, organizationIds, product: "teams" }),
    tx.query.brandPeriods.findMany({
      columns: { startsAt: true, subscriptionId: true },
      where: { organizationId },
    }),
  ]);

  const missing = listMissing({ contracts, now, opened });

  if (missing.length === 0) {
    return;
  }

  const usdRate = await readNewestRate(tx, currency);

  await tx
    .insert(tables.brandPeriods)
    .values(
      missing.map(({ contract, endsAt, startsAt, subscriptionId }) => ({
        currency,
        endsAt,
        organizationId,
        personCents: getPersonPrice(contract),
        startsAt,
        subscriptionId,
        usdRate,
      })),
    )
    .onConflictDoNothing();
}

/** Each month Stripe counts from its anchor, from the last one we know until the one it's in. */
function listCardMonths(
  { periodStart, startedAt }: Card,
  { anchor, known }: { anchor: Date; known: Date | null },
): { endsAt: Date; startsAt: Date }[] {
  if (!periodStart) {
    return [];
  }

  const starts: Date[] = [];

  for (let month = 0; addMonths(anchor, month) < periodStart; month += 1) {
    starts.push(addMonths(anchor, month));
  }

  const missed = starts.map((startsAt, index) => ({
    endsAt: starts[index + 1] ?? periodStart,
    startsAt,
  }));

  // A whole month, also of one Stripe cut short: a day costs its share of all the month's days.
  const months = starts.length + (addMonths(anchor, starts.length) > periodStart ? 0 : 1);

  return [
    ...missed.filter(({ endsAt, startsAt }) =>
      known ? startsAt >= known : endsAt > (startedAt ?? periodStart),
    ),
    { endsAt: addMonths(anchor, months), startsAt: periodStart },
  ];
}

/**
 * Every month a Teams company's card had up to its last day here, whenever the news of each comes: before midnight or
 * after it, once or twice, before what comes next took its place or after.
 */
export async function openCardMonths(
  tx: TransactionClient,
  {
    anchor,
    card,
    currency,
    personCents: agreed,
  }: {
    anchor: Date;
    card: Card;
    /** The card's own: a contract can have fixed another one for the company since its page was opened. */
    currency: string;
    personCents?: number;
  },
): Promise<void> {
  const { endsAt: cardEndsAt, id: subscriptionId, referenceId: organizationId, stopsOn } = card;
  const { timeZone } = await readBillTerms(tx, organizationId);

  const newest = await tx.query.brandPeriods.findFirst({
    columns: { endsAt: true, startsAt: true },
    orderBy: { startsAt: "desc" },
    where: { subscriptionId },
  });

  // It gave nobody anything before its days were over.
  if (!newest && card.isOver) {
    return;
  }

  const missing = listCardMonths(card, { anchor, known: newest?.endsAt ?? null })
    .filter(({ startsAt }) => !newest || startsAt > newest.startsAt)
    .filter(
      ({ startsAt }) => !stopsOn || getDateInTimeZone({ date: startsAt, timeZone }) <= stopsOn,
    )
    // One that Stripe began before it heard that the company had closed.
    .filter(({ startsAt }) => !cardEndsAt || startsAt < cardEndsAt);

  if (missing.length === 0) {
    return;
  }

  const [usdRate, personCents] = await Promise.all([
    readNewestRate(tx, currency),
    readCardPrice(tx, { agreed, subscriptionId }),
  ]);

  await tx
    .insert(tables.brandPeriods)
    .values(
      missing.map((month) => ({
        ...month,
        currency,
        organizationId,
        personCents,
        subscriptionId,
        usdRate,
      })),
    )
    .onConflictDoNothing();
}

/**
 * The months these contracts are in that nothing opened yet, as they'll be opened: a page read between midnight
 * and our hourly job says what it says at any other minute. Nothing was used in one, or it'd be open.
 */
export async function drawMissingMonths(
  tx: TransactionClient,
  {
    contracts,
    currencyOf,
    now,
    opened,
  }: {
    contracts: readonly Contract[];
    currencyOf: (organizationId: string) => string;
    now: Date;
    opened: readonly Opened[];
  },
): Promise<BrandPeriod[]> {
  const missing = listMissing({ contracts, now, opened }).flatMap((month) => {
    const { organizationId } = month.contract;

    return organizationId
      ? [{ ...month, currency: currencyOf(organizationId), organizationId }]
      : [];
  });

  const currencies = [...new Set(missing.map(({ currency }) => currency))];

  const rates = new Map(
    await Promise.all(
      currencies.map(async (currency) => [currency, await readNewestRate(tx, currency)] as const),
    ),
  );

  return missing.map(
    ({ contract, currency, endsAt, organizationId, startsAt, subscriptionId }) => ({
      billedAt: null,
      closedAt: null,
      createdAt: startsAt,
      currency,
      endsAt,
      id: keyOf({ startsAt, subscriptionId }),
      organizationId,
      pauses: [],
      personCents: getPersonPrice(contract),
      reservedMicros: 0n,
      settledMicros: 0n,
      startsAt,
      subscriptionId,
      unpaidSince: null,
      updatedAt: startsAt,
      usdRate: rates.get(currency) ?? null,
    }),
  );
}

/**
 * Where work a closed bill admitted goes: the next bill of the same plan. Null once that plan has
 * none, even when the company took a new plan since, so the rest of the work is ours.
 */
export async function findNextPeriod(
  tx: TransactionClient,
  { now, period }: { now: Date; period: BrandPeriod },
): Promise<BrandPeriod | null> {
  const next = await openPeriod(tx, { now, organizationId: period.organizationId });
  return next?.subscriptionId === period.subscriptionId ? next : null;
}

/** AI is counted in dollars and a limit is set in the company's currency, at the rate the month opened with. */
export function getLimitInDollars({
  limitMicros,
  usdRate,
}: {
  limitMicros: bigint;
  usdRate: BrandPeriod["usdRate"];
}): bigint {
  return usdRate === null ? limitMicros : BigInt(Math.floor(Number(limitMicros) / Number(usdRate)));
}

type Spent = Pick<BrandPeriod, "reservedMicros" | "settledMicros" | "usdRate">;

type Room = { period: Spent; terms: Pick<BillTerms, "ceiling" | "fixedMicros" | "limitMicros"> };

/** What the limit the company set leaves for new work, the subscription included; null without one. */
export function getLimitRoom({ period, terms: { fixedMicros, limitMicros } }: Room): bigint | null {
  return limitMicros === null
    ? null
    : getLimitInDollars({ limitMicros, usdRate: period.usdRate }) -
        fixedMicros -
        period.settledMicros -
        period.reservedMicros;
}

/**
 * The same of our own ceiling, over every month until the first bill is paid; null without one. `last` is of
 * where even dated and begun work stops.
 */
export function getCeilingRoom(
  { period, terms: { ceiling } }: Room,
  { last = false }: { last?: boolean } = {},
): bigint | null {
  return (
    ceiling &&
    (last ? ceiling.lastMicros : ceiling.micros) -
      ceiling.usedBefore -
      period.settledMicros -
      period.reservedMicros
  );
}

/** What's left for new work, whichever ends first; null when nothing holds it. */
export function getRoom(room: Room): bigint | null {
  const [least = null, other = null] = [getLimitRoom(room), getCeilingRoom(room)].filter(
    (left) => left !== null,
  );

  return least !== null && other !== null && other < least ? other : least;
}
