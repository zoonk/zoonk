import "server-only";
import { type BrandPeriod, type Filter, type TransactionClient, foundRow, tables } from "@zoonk/db";
import { listContractMonths } from "../../../companies/money/contract-month";
import { findLivePlan, getPlanMonth } from "../../../companies/money/find-live-plan";
import { readNewestRate, readPersonCents } from "../../../companies/money/month-money";
import { type Contract, getPersonPrice } from "../../../contracts/contract";
import { readContracts } from "../../../contracts/read-contracts";
import { readPlans } from "../../../contracts/read-plans";
import { sumOtherMonths } from "../../../teams/money/_utils/ai-ceiling";
import { findBrandSubscription } from "../../sites/subscription";
import { type BillTerms, readBillTerms } from "./bill-terms";
import { type Held, sumHeld } from "./held";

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

/** What the month's plan pays for a dollar of our AI, in micros. Null until Stripe was asked for it. */
export async function readAiPrice(
  tx: TransactionClient,
  { subscriptionId }: Pick<BrandPeriod, "subscriptionId">,
): Promise<number | null> {
  const plan = foundRow(
    await tx.query.subscriptions.findFirst({
      columns: { aiPriceMicros: true },
      where: { id: subscriptionId },
    }),
  );

  return plan.aiPriceMicros;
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
      settledMicros: 0n,
      startsAt,
      subscriptionId,
      updatedAt: startsAt,
      usdRate: rates.get(currency) ?? null,
    }),
  );
}

/** The month a card of Teams that isn't paid, or that our team paused, still has. */
async function findUnpaidMonth(
  tx: TransactionClient,
  { now, period: { organizationId, subscriptionId } }: { now: Date; period: BrandPeriod },
): Promise<BrandPeriod | null> {
  const { product } = await readBillTerms(tx, organizationId);

  if (product === "brands") {
    return null;
  }

  const organizationIds = [organizationId];
  const { cards } = await readPlans({ db: tx, now, organizationIds, product });
  const card = cards.find(({ id, isOver }) => id === subscriptionId && !isOver);

  const month = card?.periodStart
    ? await tx.query.brandPeriods.findFirst({
        where: { startsAt: { eq: card.periodStart }, subscriptionId },
      })
    : null;

  return month && !month.closedAt ? month : null;
}

/**
 * The month a plan is in now, where work that an earlier one admitted goes. Null once that plan has none, even when
 * the company took a new plan since, so the rest of the work is ours.
 */
export async function findNextPeriod(
  tx: TransactionClient,
  { now, period }: { now: Date; period: BrandPeriod },
): Promise<BrandPeriod | null> {
  const { organizationId, subscriptionId } = period;
  const live = await openPeriod(tx, { now, organizationId });

  return live?.subscriptionId === subscriptionId ? live : findUnpaidMonth(tx, { now, period });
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

/** Without its id, nothing of it is on any month yet. */
type Spent = Partial<Pick<BrandPeriod, "id" | "subscriptionId">> &
  Pick<BrandPeriod, "settledMicros" | "usdRate">;

export type Room = {
  /** Of this company, as `listHeld` has it. */
  held: readonly Held[];
  period: Spent;
  terms: Pick<BillTerms, "ceiling" | "fixedMicros" | "limitMicros">;
};

/** What the limit the company set leaves for new work, the subscription included; null without one. */
export function getLimitRoom({
  held,
  period,
  terms: { fixedMicros, limitMicros },
}: Room): bigint | null {
  // What another plan admitted is never on this one.
  const own = held.filter(
    ({ subscriptionId }) => (period.subscriptionId ?? subscriptionId) === subscriptionId,
  );

  return limitMicros === null
    ? null
    : getLimitInDollars({ limitMicros, usdRate: period.usdRate }) -
        fixedMicros -
        period.settledMicros -
        sumHeld(own);
}

/**
 * The same of our own ceiling, over every month until the first bill is paid; null without one. `last` is of
 * where even dated and begun work stops.
 */
export function getCeilingRoom(
  { held, period, terms: { ceiling } }: Room,
  { last = false }: { last?: boolean } = {},
): bigint | null {
  return (
    ceiling &&
    (last ? ceiling.lastMicros : ceiling.micros) -
      sumOtherMonths(ceiling, period) -
      period.settledMicros -
      sumHeld(held)
  );
}

/** What's left for new work, whichever ends first; null when nothing holds it. */
export function getRoom(room: Room): bigint | null {
  const [least = null, other = null] = [getLimitRoom(room), getCeilingRoom(room)].filter(
    (left) => left !== null,
  );

  return least !== null && other !== null && other < least ? other : least;
}
