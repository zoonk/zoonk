import "server-only";
import { type BrandPeriod, type Filter, type TransactionClient, foundRow, tables } from "@zoonk/db";
import { getContractMonth } from "../../../companies/money/contract-month";
import {
  findLivePlan,
  getPlanMonth,
  readContractRuns,
} from "../../../companies/money/find-live-plan";
import { readNewestRate, readPersonCents } from "../../../companies/money/month-money";
import { type ContractRun } from "../../../contracts/contract-runs";
import { findBrandSubscription } from "../../sites/subscription";
import { type BillTerms, readBillTerms } from "./bill-terms";

async function openTeamPeriod(
  tx: TransactionClient,
  { now, organizationId, personCents: agreed, terms }: Opening & { terms: BillTerms },
): Promise<BrandPeriod | null> {
  const { currency, planName, timeZone } = terms;
  const plan = await findLivePlan(tx, { now, organizationId, planName });

  if (!plan) {
    return null;
  }

  const { id: subscriptionId } = plan;
  const { endsAt, startsAt } = getPlanMonth(plan, { now, timeZone });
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

type Opening = {
  now: Date;
  organizationId: string;
  /** What a person costs, when the plan just said it. */
  personCents?: number;
};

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

function keyOf(subscriptionId: string, startsAt: Date): string {
  return `${subscriptionId}:${startsAt.getTime()}`;
}

function listRunMonths({
  now,
  run: { endsAt, startsAt },
  timeZone,
}: {
  now: Date;
  run: ContractRun;
  timeZone: string;
}): { endsAt: Date; startsAt: Date }[] {
  const until = endsAt && endsAt <= now ? new Date(endsAt.getTime() - 1) : now;
  const months: { endsAt: Date; startsAt: Date }[] = [];

  for (let moment = startsAt; moment <= until; moment = months.at(-1)?.endsAt ?? now) {
    months.push(getContractMonth({ now: moment, startsAt, timeZone }));
  }

  return months;
}

/**
 * Every month a Teams company's contracts had until now, so one whose first day already passed when our team
 * gave it, or that began and ended while our hourly job was down, is charged for all its days.
 */
export async function openContractMonths(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<void> {
  const { currency, planName, timeZone } = await readBillTerms(tx, organizationId);

  const [runs, opened] = await Promise.all([
    readContractRuns(tx, { organizationId, planName }),
    tx.query.brandPeriods.findMany({
      columns: { startsAt: true, subscriptionId: true },
      where: { organizationId },
    }),
  ]);

  const known = new Set(opened.map((one) => keyOf(one.subscriptionId, one.startsAt)));

  const missing = runs
    .filter(({ startsAt }) => startsAt <= now)
    .flatMap((run) =>
      listRunMonths({ now, run, timeZone }).map((month) => ({ ...month, subscriptionId: run.id })),
    )
    .filter(({ startsAt, subscriptionId }) => !known.has(keyOf(subscriptionId, startsAt)));

  if (missing.length === 0) {
    return;
  }

  const usdRate = await readNewestRate(tx, currency);

  const prices = await Promise.all(
    missing.map(({ subscriptionId }) =>
      readPersonCents(tx, { plan: { id: subscriptionId, provider: "zoonk" } }),
    ),
  );

  await tx
    .insert(tables.brandPeriods)
    .values(
      missing.map((month, index) => ({
        ...month,
        currency,
        organizationId,
        personCents: prices[index],
        usdRate,
      })),
    )
    .onConflictDoNothing();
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
