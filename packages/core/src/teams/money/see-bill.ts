import "server-only";
import { BILL_CURRENCIES, getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { type BrandPeriod, db, desc } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { z } from "zod";
import { toCents } from "../../brands/billing/_utils/bill-amounts";
import { type BillTerms, readBillTerms } from "../../brands/billing/_utils/bill-terms";
import { getLimitRoom } from "../../brands/billing/_utils/period";
import { PAUSES, isPausedAt } from "../../companies/money/card-pause";
import { findLivePlan, readContractRuns } from "../../companies/money/find-live-plan";
import { findRunAhead } from "../../contracts/contract-runs";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { ceilingSchema, readShownCeiling } from "./_utils/read-ceiling";
import { type TeamMonth, readPaidBeforeStart, readTeamMonths } from "./_utils/read-team-month";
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

export const cardPlanSchema = z.object({
  /** The first day of the contract that comes after it. */
  contractOn: z.date().nullable(),
  endsAt: z.date().nullable(),
  /** Its card failed for a week, so nothing new starts until it's paid, and nobody pays for those days. */
  isPaused: z.boolean(),
  /** Its owner canceled, and can still keep it. */
  isTheirsToKeep: z.boolean(),
  kind: z.literal("card"),
  monthEndsAt: z.date().nullable(),
  /** When it closes, or closed, unless the card is paid. */
  paidBy: z.date().nullable(),
});

export const contractPlanSchema = z.object({
  aiInsideCents: cents.nullable(),
  /** Null once it passed: it goes on until our team ends it. */
  endsOn: z.date().nullable(),
  kind: z.literal("contract"),
  priceCents: cents.nullable(),
  unit: z.enum(["everyone", "personMonth"]),
});

const planSchema = z.discriminatedUnion("kind", [noPlanSchema, cardPlanSchema, contractPlanSchema]);

type Plan = z.infer<typeof planSchema>;

async function readContract(subscriptionId: string, today: Date): Promise<Plan> {
  const contract = await db.query.organizationContracts.findFirst({ where: { subscriptionId } });

  return contract
    ? {
        aiInsideCents: contract.aiInside ? Number(contract.aiInsideUpTo ?? 0n) : null,
        endsOn: contract.endsOn && contract.endsOn >= today ? contract.endsOn : null,
        kind: "contract",
        priceCents: contract.price === null ? null : Number(contract.price),
        unit: contract.priceUnit,
      }
    : { kind: "none" };
}

type Asked = { now: Date; organizationId: string; timeZone: string };

/** `subscriptionId` says which months are its own, so the one going on isn't among the bills. */
type Shown = { plan: Plan; subscriptionId: string | null };

/** One that failed stays here after it stopped counting, so its owner still finds where to change it. */
async function readCard({ now, organizationId, timeZone }: Asked): Promise<Shown> {
  const [plan, runs] = await Promise.all([
    db.query.subscriptions.findFirst({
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
    }),
    readContractRuns(db, { organizationId, planName: TEAMS_PLAN.name }),
  ]);

  if (!plan) {
    return { plan: { kind: "none" }, subscriptionId: null };
  }

  const contract = findRunAhead(runs, now);
  const failed = plan.brandPeriods.find(({ resumedAt }) => resumedAt === null);

  return {
    plan: {
      contractOn: contract && getDateInTimeZone({ date: contract.startsAt, timeZone }),
      endsAt: plan.cancelAt ?? (plan.cancelAtPeriodEnd ? plan.periodEnd : null),
      isPaused: plan.brandPeriods.some((month) => isPausedAt(month, now)),
      isTheirsToKeep: plan.cancelAtPeriodEnd === true,
      kind: "card",
      monthEndsAt: plan.periodEnd,
      paidBy: failed?.pausedAt ?? null,
    },
    subscriptionId: plan.id,
  };
}

/** The plan that's on, as access has it. */
async function readPlan(asked: Asked): Promise<Shown> {
  const { now, organizationId, timeZone } = asked;
  const live = await findLivePlan(db, { now, organizationId, planName: TEAMS_PLAN.name });

  return live?.provider === "zoonk"
    ? {
        plan: await readContract(live.id, getDateInTimeZone({ date: now, timeZone })),
        subscriptionId: live.id,
      }
    : readCard(asked);
}

/** What's over is a bill, even before our hourly job closes it. */
async function readMonths({
  now,
  organizationId,
  subscriptionId,
}: {
  now: Date;
  organizationId: string;
  subscriptionId: string | null;
}): Promise<{ bills: TeamMonth[]; month: TeamMonth | null }> {
  const [periods, paidBeforeStart] = await Promise.all([
    db.query.brandPeriods.findMany({
      limit: BILLS_SHOWN,
      orderBy: { startsAt: "desc" },
      where: { organizationId },
    }),
    readPaidBeforeStart(db, organizationId),
  ]);

  const months = await readTeamMonths(db, { now, periods });

  const running = periods.find(
    (period) =>
      period.subscriptionId === subscriptionId && period.startsAt <= now && now < period.endsAt,
  );

  return {
    bills: [...months.filter(({ id }) => id !== running?.id), ...paidBeforeStart].toSorted(
      (a, b) => Number(b.firstDay) - Number(a.firstDay),
    ),
    month: months.find(({ id }) => id === running?.id) ?? null,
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

    const { plan, subscriptionId } = await readPlan({
      now,
      organizationId,
      timeZone: company.timeZone,
    });

    const { bills, month } = await readMonths({ now, organizationId, subscriptionId });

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

    const [month] = await readTeamMonths(db, { now, periods: period ? [period] : [] });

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
