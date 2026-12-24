import "server-only";
import { BILL_CURRENCIES, getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { type BrandPeriod, type Subscription, prisma } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { z } from "zod";
import { toCents } from "../../brands/billing/_utils/bill-amounts";
import { type BillTerms, readBillTerms } from "../../brands/billing/_utils/bill-terms";
import { getLimitRoom } from "../../brands/billing/_utils/period";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { ceilingSchema, readShownCeiling } from "./_utils/read-ceiling";
import { type TeamMonth, readTeamMonths } from "./_utils/read-team-month";
import { countPeople, listTeamsBillSettings } from "./_utils/teams-bill-settings";
import { TEAMS_PLAN } from "./_utils/teams-plan";

/** Bills shown before the running month's. */
const BILLS_SHOWN = 24;

const cents = z.int().nonnegative();

const kindsSchema = z
  .partialRecord(z.enum(["call", "chat", "help", "newLesson"]), cents)
  .nullable();

const monthSchema = z.object({
  ai: z.object({ cents, kinds: kindsSchema }),
  currency: z.string(),
  endsAt: z.date(),
  id: z.string(),
  people: z.object({ cents, count: z.int().nonnegative() }),
  personCents: cents.nullable(),
  startsAt: z.date(),
  totalCents: cents,
});

const planSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("none") }),
  z.object({
    /** When it stops, after its owner canceled it. */
    endsAt: z.date().nullable(),
    kind: z.literal("card"),
    /** The last day a card that failed still counts. */
    paidBy: z.date().nullable(),
  }),
  z.object({
    /** Null when AI is on the bill. */
    aiInsideCents: cents.nullable(),
    endsOn: z.date().nullable(),
    kind: z.literal("contract"),
    priceCents: cents.nullable(),
    unit: z.enum(["everyone", "personMonth"]),
  }),
]);

type Plan = z.infer<typeof planSchema>;

async function readContract({ id }: Subscription): Promise<Plan> {
  const contract = await prisma.organizationContract.findUnique({ where: { subscriptionId: id } });

  return contract
    ? {
        aiInsideCents: contract.aiInside ? Number(contract.aiInsideUpTo ?? 0n) : null,
        endsOn: contract.endsOn,
        kind: "contract",
        priceCents: contract.price === null ? null : Number(contract.price),
        unit: contract.priceUnit,
      }
    : { kind: "none" };
}

async function readPlan(organizationId: string, now: Date): Promise<Plan> {
  const plan = await prisma.subscription.findFirst({
    orderBy: [{ periodStart: "desc" }, { id: "desc" }],
    where: {
      endedAt: null,
      periodStart: { lte: now },
      plan: TEAMS_PLAN.name,
      referenceId: organizationId,
      status: { notIn: ["canceled", "incomplete", "incomplete_expired"] },
    },
  });

  if (!plan) {
    return { kind: "none" };
  }

  if (plan.provider === "zoonk") {
    return readContract(plan);
  }

  const isUnpaid = plan.status === "past_due" || plan.status === "unpaid";

  return {
    endsAt: plan.cancelAt ?? (plan.cancelAtPeriodEnd ? plan.periodEnd : null),
    kind: "card",
    paidBy:
      isUnpaid && plan.periodStart ? new Date(plan.periodStart.getTime() + MS_PER_WEEK) : null,
  };
}

async function readMonths(organizationId: string, now: Date): Promise<TeamMonth[]> {
  const periods = await prisma.brandPeriod.findMany({
    orderBy: { startsAt: "desc" },
    take: BILLS_SHOWN,
    where: { organizationId },
  });

  return readTeamMonths(prisma, { now, periods });
}

/** What the company pays, for its owners: the running month's two lines and each month before. */
export const seeBill = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeBill",
  needs: "owns",
  output: z.object({
    bills: z.array(monthSchema),
    /** Ours, until its first bill is paid. */
    ceiling: ceilingSchema.nullable(),
    currency: z.string(),
    month: monthSchema.nullable(),
    /** What each person would cost, for a company that doesn't pay yet. */
    offerCents: cents,
    people: z.int().nonnegative(),
    plan: planSchema,
  }),
  reach: "company",
  run: async ({ actor: { organizationId }, now }) => {
    const [[company], months, plan, people, ceiling] = await Promise.all([
      listTeamsBillSettings(prisma, [organizationId]),
      readMonths(organizationId, now),
      readPlan(organizationId, now),
      countPeople(prisma, organizationId),
      readShownCeiling(prisma, { now, organizationId }),
    ]);

    if (!company) {
      return notThere();
    }

    const currency = company.currency ?? getBillCurrency(company.country);
    const priced = BILL_CURRENCIES.find((code) => code === currency) ?? "usd";
    const month = months.find(({ endsAt, startsAt }) => startsAt <= now && now < endsAt) ?? null;

    return {
      bills: months.filter(({ id }) => id !== month?.id),
      ceiling: plan.kind === "card" ? ceiling : null,
      currency,
      month: plan.kind === "none" ? null : month,
      offerCents: TEAM_PRICES[priced].person,
      people,
      plan,
    };
  },
  tool: true,
});

/**
 * Whether the limit has no room left for anything new, which comes a little before all of it is spent. What's set
 * aside for something going on doesn't count, since part of it comes back.
 */
function isFull(period: BrandPeriod, terms: BillTerms): boolean {
  const room = getLimitRoom({ period: { ...period, reservedMicros: 0n }, terms });
  return room !== null && room < terms.startMicros;
}

/** What AI cost this month, each switch and the limit, for whoever runs it. */
export const seeAi = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeAi",
  needs: "runs",
  output: z.object({
    aiCents: cents,
    /** Ours, until its first bill is paid. */
    ceiling: ceilingSchema.nullable(),
    currency: z.string(),
    /** Nothing new starts under the company's own limit until next month. */
    isLimitFull: z.boolean(),
    kinds: kindsSchema,
    limitCents: cents.nullable(),
    monthStartsAt: z.date().nullable(),
    on: z.object({ calls: z.boolean(), chats: z.boolean(), help: z.boolean() }),
  }),
  reach: "company",
  run: async ({ actor: { organizationId }, now }) => {
    const [[company], period, ceiling, terms] = await Promise.all([
      listTeamsBillSettings(prisma, [organizationId]),
      prisma.brandPeriod.findFirst({
        where: { closedAt: null, endsAt: { gt: now }, organizationId, startsAt: { lte: now } },
      }),
      readShownCeiling(prisma, { now, organizationId }),
      readBillTerms(prisma, organizationId),
    ]);

    if (!company) {
      return notThere();
    }

    const [month] = await readTeamMonths(prisma, { now, periods: period ? [period] : [] });

    return {
      aiCents: month?.ai.cents ?? 0,
      ceiling,
      currency: company.currency ?? getBillCurrency(company.country),
      isLimitFull: period !== null && isFull(period, terms),
      kinds: month?.ai.kinds ?? null,
      limitCents: company.aiLimitMicros === null ? null : toCents(company.aiLimitMicros),
      monthStartsAt: month?.startsAt ?? null,
      on: { calls: company.callsOn, chats: company.chatsOn, help: company.helpOn },
    };
  },
  tool: true,
});
