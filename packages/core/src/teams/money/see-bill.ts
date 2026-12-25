import "server-only";
import { BILL_CURRENCIES, getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { type BrandPeriod, db, desc } from "@zoonk/db";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { z } from "zod";
import { toCents } from "../../brands/billing/_utils/bill-amounts";
import { type BillTerms, readBillTerms } from "../../brands/billing/_utils/bill-terms";
import { getLimitRoom } from "../../brands/billing/_utils/period";
import { PAUSES, isPausedAt } from "../../companies/money/card-pause";
import { type Contract, findNext, isRunning } from "../../contracts/contract";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { ceilingSchema, readShownCeiling } from "./_utils/read-ceiling";
import { type TeamMonth, readTeamMonths } from "./_utils/read-team-month";
import { countPeople, listTeamsBillSettings } from "./_utils/teams-bill-settings";
import { TEAMS_PLAN } from "./_utils/teams-plan";

const BILLS_SHOWN = 24;

const cents = z.int().nonnegative();

const kindsSchema = z
  .partialRecord(z.enum(["call", "chat", "help", "newLesson"]), cents)
  .nullable();

export const monthSchema = z.object({
  ai: z.object({
    cents,
    kinds: kindsSchema,
    owedCents: cents.describe("The part that isn't inside a contract's price"),
  }),
  /** Days a card that failed closed the plan, which nobody pays for. */
  closedDays: z.object({ firstDay: z.date(), lastDay: z.date() }).nullable(),
  currency: z.string(),
  firstDay: z.date(),
  fixedCents: cents.describe(
    "What a contract has for everybody, due in these days, or received before it ended early",
  ),
  id: z.string(),
  lastDay: z.date(),
  people: z.object({
    cents: cents.describe("By the day, for everybody who was there, so whoever left is in it too"),
    count: z.int().nonnegative(),
  }),
  personCents: cents.nullable(),
  totalCents: cents,
});

export const noPlanSchema = z.object({ kind: z.literal("none") });

const termsSchema = z.object({
  aiInsideCents: cents.nullable(),
  priceCents: cents.nullable().describe("Null when it's for nothing, to try it"),
  unit: z.enum(["everyone", "personMonth"]),
});

/** The contract that comes after what's on now, from its first day. */
export const nextSchema = termsSchema.extend({ startsOn: z.date() });

export const cardPlanSchema = z.object({
  endsAt: z.date().nullable(),
  /** Its card failed for a week, so nothing new starts until it's paid, and nobody pays for those days. */
  isPaused: z.boolean(),
  /** Its owner canceled, and can still keep it. */
  isTheirsToKeep: z.boolean(),
  kind: z.literal("card"),
  monthEndsAt: z.date().nullable(),
  next: nextSchema.nullable(),
  /** When it closes, or closed, unless the card is paid. */
  paidBy: z.date().nullable(),
});

export const contractPlanSchema = termsSchema.extend({
  /** The last day of this price. Null once the one that was agreed passed: it goes on until our team ends it. */
  endsOn: z.date().nullable(),
  kind: z.literal("contract"),
  next: nextSchema.nullable(),
});

const planSchema = z.discriminatedUnion("kind", [noPlanSchema, cardPlanSchema, contractPlanSchema]);

type Plan = z.infer<typeof planSchema>;

function toTerms({ aiInside, aiInsideUpTo, price, priceUnit }: Contract) {
  return {
    aiInsideCents: aiInside ? (aiInsideUpTo ?? 0) : null,
    priceCents: price,
    unit: priceUnit,
  };
}

function toNext(contracts: readonly Contract[]): z.infer<typeof nextSchema> | null {
  const next = findNext(contracts);
  return next?.startsOn ? { ...toTerms(next), startsOn: next.startsOn } : null;
}

type Asked = {
  contracts: readonly Contract[];
  now: Date;
  organizationId: string;
  timeZone: string;
};

/** `subscriptionId` says which months are its own, so the one going on isn't among the bills. */
type Shown = { plan: Plan; subscriptionId: string | null };

/** One that failed stays here after it stopped counting, so its owner still finds where to change it. */
async function readCard({ contracts, now, organizationId }: Asked): Promise<Shown> {
  const plan = await db.query.subscriptions.findFirst({
    orderBy: (row) => [desc(row.periodStart), desc(row.id)],
    where: {
      endedAt: { isNull: true },
      periodStart: { lte: now },
      plan: TEAMS_PLAN.name,
      provider: "stripe",
      referenceId: organizationId,
      status: { notIn: ["canceled", "incomplete", "incomplete_expired"] },
    },
    with: { brandPeriods: PAUSES },
  });

  if (!plan) {
    return { plan: { kind: "none" }, subscriptionId: null };
  }

  const failed = plan.brandPeriods.find(({ resumedAt }) => resumedAt === null);

  return {
    plan: {
      endsAt: plan.cancelAt ?? (plan.cancelAtPeriodEnd ? plan.periodEnd : null),
      isPaused: plan.brandPeriods.some((month) => isPausedAt(month, now)),
      isTheirsToKeep: plan.cancelAtPeriodEnd === true,
      kind: "card",
      monthEndsAt: plan.periodEnd,
      next: toNext(contracts),
      paidBy: failed?.pausedAt ?? null,
    },
    subscriptionId: plan.id,
  };
}

/** The plan that's on, as access has it. */
function readPlan(asked: Asked): Shown | Promise<Shown> {
  const { contracts, now, timeZone } = asked;
  const running = contracts.find((contract) => isRunning(contract));

  if (!running) {
    return readCard(asked);
  }

  const { endsOn, stopsOn, subscriptionId } = running;
  const today = getDateInTimeZone({ date: now, timeZone });
  const agreed = endsOn && endsOn >= today ? endsOn : null;

  return {
    plan: {
      ...toTerms(running),
      endsOn: stopsOn ?? agreed,
      kind: "contract",
      next: toNext(contracts),
    },
    subscriptionId,
  };
}

/** What came for a contract that never started, which has no month to be on: a bill of the day it came. */
function listReceipts(contracts: readonly Contract[]) {
  return contracts
    .filter(({ stage }) => stage === "takenBack")
    .flatMap(({ currency, payments }) =>
      payments.flatMap(({ amount, id, paidOn }) =>
        paidOn
          ? [
              {
                ai: { cents: 0, kinds: null, owedCents: 0 },
                closedDays: null,
                currency: (currency ?? DEFAULT_CURRENCY).toLowerCase(),
                firstDay: paidOn,
                fixedCents: amount,
                id,
                lastDay: paidOn,
                people: { cents: 0, count: 0 },
                personCents: null,
                totalCents: amount,
              },
            ]
          : [],
      ),
    );
}

/** What's over is a bill, even before our hourly job closes it. */
function splitMonths(
  months: readonly TeamMonth[],
  { contracts, subscriptionId }: { contracts: readonly Contract[]; subscriptionId: string | null },
): { bills: z.infer<typeof monthSchema>[]; month: TeamMonth | null } {
  const month = months.find((one) => one.isNow && one.subscriptionId === subscriptionId) ?? null;

  return {
    bills: [
      ...months.filter(({ id }) => id !== month?.id).slice(0, BILLS_SHOWN),
      ...listReceipts(contracts),
    ].toSorted((a, b) => Number(b.firstDay) - Number(a.firstDay)),
    month,
  };
}

export const seeBill = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeBill",
  needs: "owns",
  output: z.object({
    bills: z.array(monthSchema),
    ceiling: ceilingSchema.nullable(),
    currency: z.string(),
    month: monthSchema.nullable(),
    offerCents: cents,
    people: z.int().nonnegative(),
    plan: planSchema,
  }),
  reach: "company",
  run: async ({ actor: { organizationId }, now }) => {
    const [[company], people, ceiling] = await Promise.all([
      listTeamsBillSettings(db, [organizationId]),
      countPeople(db, organizationId),
      readShownCeiling(db, { now, organizationId }),
    ]);

    if (!company) {
      return notThere();
    }

    const { contracts, months } = await readTeamMonths(db, {
      now,
      organizationIds: [organizationId],
    });

    const { plan, subscriptionId } = await readPlan({
      contracts,
      now,
      organizationId,
      timeZone: company.timeZone,
    });

    const { bills, month } = splitMonths(months, { contracts, subscriptionId });

    const currency = company.currency ?? getBillCurrency(company.country);
    const priced = BILL_CURRENCIES.find((code) => code === currency) ?? "usd";

    return {
      bills,
      ceiling: plan.kind === "card" ? ceiling : null,
      currency,
      month,
      offerCents: TEAM_PRICES[priced].person,
      people,
      plan,
    };
  },
  tool: true,
});

/**
 * Comes a little before all of the limit is spent. What's set aside for something going on doesn't count,
 * since part of it comes back.
 */
function isFull(period: BrandPeriod, terms: BillTerms): boolean {
  const room = getLimitRoom({ period: { ...period, reservedMicros: 0n }, terms });
  return room !== null && room < terms.startMicros;
}

export const seeAi = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeAi",
  needs: "runs",
  output: z.object({
    aiCents: cents,
    ceiling: ceilingSchema.nullable(),
    currency: z.string(),
    isLimitFull: z.boolean(),
    kinds: kindsSchema,
    limitCents: cents.nullable(),
    monthStartsOn: z.date().nullable(),
    on: z.object({ calls: z.boolean(), chats: z.boolean(), help: z.boolean() }),
  }),
  reach: "company",
  run: async ({ actor: { organizationId }, now }) => {
    const [[company], period, ceiling, terms] = await Promise.all([
      listTeamsBillSettings(db, [organizationId]),
      db.query.brandPeriods.findFirst({
        where: {
          closedAt: { isNull: true },
          endsAt: { gt: now },
          organizationId,
          startsAt: { lte: now },
        },
      }),
      readShownCeiling(db, { now, organizationId }),
      readBillTerms(db, organizationId),
    ]);

    if (!company) {
      return notThere();
    }

    const {
      months: [month],
    } = await readTeamMonths(db, { now, onlyNow: true, organizationIds: [organizationId] });

    return {
      aiCents: month?.ai.cents ?? 0,
      ceiling,
      currency: company.currency ?? getBillCurrency(company.country),
      isLimitFull: period !== undefined && isFull(period, terms),
      kinds: month?.ai.kinds ?? null,
      limitCents: company.aiLimitMicros === null ? null : toCents(company.aiLimitMicros),
      monthStartsOn: month?.firstDay ?? null,
      on: { calls: company.callsOn, chats: company.chatsOn, help: company.helpOn },
    };
  },
  tool: true,
});
