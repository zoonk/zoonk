import "server-only";
import { BILL_CURRENCIES, getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { db } from "@zoonk/db";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { z } from "zod";
import { toCents } from "../../brands/billing/_utils/bill-amounts";
import { type BillTerms, readBillTerms } from "../../brands/billing/_utils/bill-terms";
import { getLimitRoom } from "../../brands/billing/_utils/period";
import { findOpenPause, isPausedAt } from "../../companies/money/card-pause";
import { findCard } from "../../contracts/card";
import { type Contract, findNext, isRunning } from "../../contracts/contract";
import { type Plans, findPlanNow } from "../../contracts/read-plans";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { ceilingSchema, readShownCeiling } from "./_utils/read-ceiling";
import { type TeamMonth, readTeamMonths } from "./_utils/read-team-month";
import { countPeople, listTeamsBillSettings } from "./_utils/teams-bill-settings";

const BILLS_SHOWN = 24;

const cents = z.int().nonnegative();

const kindsSchema = z
  .partialRecord(z.enum(["call", "chat", "help", "newLesson"]), cents)
  .nullable()
  .describe("`newLesson` is “New content” on their bill: lessons, mind maps and study plans");

export const monthSchema = z.object({
  ai: z.object({
    cents,
    kinds: kindsSchema,
    owedCents: cents.describe("The part that isn't inside a contract's price"),
  }),
  /** Days a card that failed closed the plan, which nobody pays for. */
  closedDays: z.array(z.object({ firstDay: z.date(), lastDay: z.date() })),
  currency: z.string(),
  firstDay: z.date(),
  fixedCents: cents.describe(
    "What a contract has for everybody, due in these days, or received before it ended early",
  ),
  id: z.string(),
  isUnpaid: z.boolean().describe("Their card was refused for it, and it wasn't paid since"),
  lastDay: z.date(),
  people: z.object({
    cents: cents.describe("By the day, for everybody who was there, so whoever left is in it too"),
    count: z.int().nonnegative(),
  }),
  personCents: cents.nullable(),
  totalCents: cents,
});

const termsSchema = z.object({
  aiInsideCents: cents.nullable(),
  priceCents: cents.nullable().describe("Null when it's for nothing, to try it"),
  unit: z.enum(["everyone", "personMonth"]),
});

/** The contract that comes after what's on now, from its first day. */
export const nextSchema = termsSchema.extend({ startsOn: z.date() });

export const noPlanSchema = z.object({ kind: z.literal("none"), next: nextSchema.nullable() });

export const receivedSchema = z.object({
  cents,
  currency: z.string(),
  id: z.string(),
  paidOn: z.date(),
  startsOn: z.date().nullable().describe("The first day of the plan it's for, if still to come"),
});

export const cardPlanSchema = z.object({
  endsAt: z.date().nullable(),
  /** It ended today and goes on until midnight, so a new one can be bought and starts tomorrow. */
  isLastDay: z.boolean(),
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

/** `subscriptionId` says which months are its own, so the one going on isn't among the bills. */
type Shown = { plan: Plan; subscriptionId: string | null };

/**
 * The plan that's on, as access has it. A card that failed stays here after it closed, so its owner still finds where
 * to change it. One a contract ended is over, though Stripe may still have it.
 */
function describePlan(
  { cards, contracts }: Plans,
  { now, today }: { now: Date; today: Date },
): Shown {
  const next = toNext(contracts);
  const running = contracts.find((contract) => isRunning(contract));

  if (running) {
    const { endsOn, stopsOn, subscriptionId } = running;
    const agreed = endsOn && endsOn >= today ? endsOn : null;

    return {
      plan: { ...toTerms(running), endsOn: stopsOn ?? agreed, kind: "contract", next },
      subscriptionId,
    };
  }

  const card = findCard(cards);

  if (!card) {
    return { plan: { kind: "none", next }, subscriptionId: null };
  }

  const { brandPeriods, cancelAt, cancelAtPeriodEnd, endedAt, id, periodEnd } = card;
  const [failedAt] = brandPeriods.flatMap((month) => findOpenPause(month) ?? []);

  return {
    plan: {
      endsAt: endedAt ?? cancelAt ?? (cancelAtPeriodEnd ? periodEnd : null),
      isLastDay: endedAt !== null,
      isPaused: brandPeriods.some((month) => isPausedAt(month, now)),
      isTheirsToKeep: cancelAtPeriodEnd === true && endedAt === null,
      kind: "card",
      monthEndsAt: periodEnd,
      next,
      paidBy: failedAt ?? null,
    },
    subscriptionId: id,
  };
}

/** Installments that came and aren't on a bill yet, or never will be, since the plan was taken back. */
function listReceived(contracts: readonly Contract[], billed: ReadonlySet<string>) {
  return contracts.flatMap(({ currency, payments, stage, startsOn }) =>
    payments.flatMap(({ amount, id, kind, paidOn }) =>
      paidOn && kind === "agreed" && !billed.has(id)
        ? [
            {
              cents: amount,
              currency: (currency ?? DEFAULT_CURRENCY).toLowerCase(),
              id,
              paidOn,
              startsOn: stage === "upcoming" ? startsOn : null,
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
) {
  const month = months.find((one) => one.isNow && one.subscriptionId === subscriptionId) ?? null;
  const bills = months.filter(({ id }) => id !== month?.id);

  return {
    // However old, one that isn't paid is still theirs to pay.
    bills: bills.filter(({ isUnpaid }, index) => isUnpaid || index < BILLS_SHOWN),
    month,
    received: listReceived(contracts, new Set(bills.flatMap(({ fixedIds }) => fixedIds))),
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
    received: z
      .array(receivedSchema)
      .describe("Came and isn't on a bill. One due this month is in the month's fixedCents too"),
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

    const { months, plans } = await readTeamMonths(db, { now, organizationIds: [organizationId] });

    const today = getDateInTimeZone({ date: now, timeZone: company.timeZone });
    const { plan, subscriptionId } = describePlan(plans, { now, today });
    const { bills, month, received } = splitMonths(months, { ...plans, subscriptionId });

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
      received,
    };
  },
  tool: true,
});

/**
 * Comes a little before all of the limit is spent. What's set aside for something going on doesn't count,
 * since part of it comes back.
 */
function isFull(period: TeamMonth["used"], terms: BillTerms): boolean {
  const room = getLimitRoom({ held: [], period, terms });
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
    const reading = readBillTerms(db, organizationId);

    const [[company], ceiling, terms, { months, plans }] = await Promise.all([
      listTeamsBillSettings(db, [organizationId]),
      readShownCeiling(db, { now, organizationId, terms: reading }),
      reading,
      readTeamMonths(db, { now, onlyNow: true, organizationIds: [organizationId] }),
    ]);

    if (!company) {
      return notThere();
    }

    // The month new work goes on, before anything opened it too.
    const { card, contract } = findPlanNow(plans, now);
    const planId = contract?.subscriptionId ?? card?.id;
    const month = months.find((one) => one.isNow && one.subscriptionId === planId);

    return {
      aiCents: month?.ai.cents ?? 0,
      ceiling,
      currency: company.currency ?? getBillCurrency(company.country),
      isLimitFull: month !== undefined && isFull(month.used, terms),
      kinds: month?.ai.kinds ?? null,
      limitCents: company.aiLimitMicros === null ? null : toCents(company.aiLimitMicros),
      monthStartsOn: month?.firstDay ?? null,
      on: { calls: company.callsOn, chats: company.chatsOn, help: company.helpOn },
    };
  },
  tool: true,
});
