import { addIsoDays, daysBetweenIsoDays, getIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { CONTRACT_PLANS } from "../../contracts/contract-terms";
import { addMonths, listAskedPayments } from "../../contracts/payment-days";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { getFirstCharge } from "../billing/first-charge";
import { findPriceTable } from "../billing/get-prices";
import { type PriceTable, findPrices, getPriceCurrency, quoteMonth } from "../billing/prices";
import { countStudents } from "../people/count-students";
import { isWithoutDays } from "./had-no-days";
import { readPlanSurroundings } from "./plan-lender";
import { getLastDays } from "./school-plan";

const MONTHS_A_YEAR = 12;
const day = z.iso.date();

const contractSchema = z.object({
  /** In the currency's smallest unit. Null for a trial. */
  amount: z.number().nullable(),
  currency: z.string().nullable(),
  endsOn: day,
  hasFile: z.boolean(),
  id: z.string(),
  /** The price is for exactly a year. */
  isYear: z.boolean(),
  /** What's owed first, then the next one, then what was paid. */
  payments: z.array(
    z.object({
      amount: z.number().nullable(),
      dueOn: day,
      hasInvoice: z.boolean(),
      id: z.string(),
      paidOn: day.nullable(),
      state: z.enum(["late", "next", "paid"]),
    }),
  ),
  people: z.number(),
  /** How many of a network's schools it covers. Null for a school's own. */
  schools: z.number().nullable(),
});

const outputSchema = z.object({
  /** Null for a plan paid by card or lent by its network, whose price isn't this school's to see. */
  contract: contractSchema.nullable(),
  /** Today and its last day included. Null unless it has a last day and hasn't reached it. */
  daysLeft: z.number().nullable(),
  /**
   * When it's over: the last day everything works, and the last day it can be read and taken, which isn't the
   * last while another plan is on its way.
   */
  ends: z.object({ endedOn: day, readUntil: day, worksUntil: day }).nullable(),
  /** The first day a card pays when it's bought today, during its own trial. */
  firstChargeOn: day.nullable(),
  /** Its trial was over from the start: whoever opened it had their days with another school. */
  hadNoDays: z.boolean(),
  /** Paid by card, so its price and invoices are Stripe's to say. */
  isCard: z.boolean(),
  /** What it has, or had, is its days to try. */
  isTrial: z.boolean(),
  /** The network that lends it, by name. */
  lentBy: z.string().nullable(),
  /** What the other plan would cost a month with today's students, for a school on School by contract. */
  more: z.object({ amount: z.number(), currency: z.string() }).nullable(),
  /** The first day of the plan agreed for later. */
  nextOn: day.nullable(),
  /** What a month of each plan costs with today's students. Null when there's nothing to pay for here. */
  offers: z
    .array(
      z.object({
        amount: z.number(),
        currency: z.string(),
        perStudent: z.number(),
        plan: z.enum(CONTRACT_PLANS.schools),
        students: z.number(),
      }),
    )
    .nullable(),
  plan: z.enum(CONTRACT_PLANS.schools).nullable(),
  state: z.enum(["active", "closed", "none", "notice", "readOnly"]),
  students: z.number().nullable(),
  /** The last day of a plan that hasn't ended. Null for one that renews. */
  until: day.nullable(),
});

export type SchoolContract = z.output<typeof outputSchema>;

/** None picked is all of them. */
function countCovered(coveredIds: readonly string[], schoolCount: number): number {
  return coveredIds.length > 0 ? coveredIds.length : schoolCount;
}

async function findContract(db: SchoolsDb, subscriptionId: string | null) {
  return subscriptionId === null
    ? null
    : db.query.organizationContracts.findFirst({
        columns: {
          coveredIds: true,
          currency: true,
          endsOn: true,
          fileUrl: true,
          id: true,
          people: true,
          price: true,
          startsOn: true,
        },
        where: { subscriptionId },
        with: {
          payments: {
            columns: { amount: true, dueOn: true, fileUrl: true, id: true, paidOn: true },
            orderBy: { dueOn: "asc" },
          },
        },
      });
}

function toContract({
  row,
  schoolCount,
  today,
}: {
  row: Awaited<ReturnType<typeof findContract>>;
  schoolCount: number;
  today: string;
}): z.input<typeof contractSchema> | null {
  if (!row?.startsOn || !row.endsOn) {
    return null;
  }

  const [startsOn, endsOn] = [toIsoDay(row.startsOn), toIsoDay(row.endsOn)];

  const payments = listAskedPayments(row).map(({ amount, dueOn, fileUrl, id, paidOn }) => ({
    amount: amount === null ? null : Number(amount),
    dueOn: toIsoDay(dueOn),
    hasInvoice: fileUrl !== null,
    id,
    paidOn: paidOn && toIsoDay(paidOn),
  }));

  const owed = payments.filter(({ paidOn }) => !paidOn);
  const next = owed.find(({ dueOn }) => dueOn >= today);

  return {
    amount: row.price === null ? null : Number(row.price),
    currency: row.currency,
    endsOn,
    hasFile: row.fileUrl !== null,
    id: row.id,
    isYear: endsOn === addIsoDays({ day: addMonths(startsOn, MONTHS_A_YEAR), days: -1 }),
    payments: [
      ...owed
        .filter(({ dueOn }) => dueOn < today)
        .map((payment) => ({ ...payment, state: "late" as const })),
      ...(next ? [{ ...next, state: "next" as const }] : []),
      ...payments
        .filter(({ paidOn }) => paidOn)
        .toReversed()
        .map((payment) => ({ ...payment, state: "paid" as const })),
    ],
    people: row.people ?? 0,
    schools: schoolCount > 0 ? countCovered(row.coveredIds, schoolCount) : null,
  };
}

function toEnds({ plan: { endsAt, isCard, isTrial, state }, timeZone }: SchoolFacts) {
  return endsAt && state !== "active" && state !== "none"
    ? getLastDays({ endsAt, isCard, isTrial, timeZone })
    : null;
}

/**
 * A school pays for itself, once no contract, network or card does, or will. Its own trial can be paid any day.
 */
function canPay({ kind, plan, ...school }: SchoolFacts): boolean {
  return (
    kind !== "network" &&
    !plan.nextStartsAt &&
    (plan.state !== "active" || isOwnTrial({ plan, ...school }))
  );
}

/** One it can pay to go on from, while it runs. */
function isOwnTrial({ id, plan }: Pick<SchoolFacts, "id" | "plan">): boolean {
  return plan.state === "active" && plan.isTrial && !plan.isCard && plan.signedById === id;
}

type Offering = {
  /** Null while Stripe doesn't answer, and then there's nothing to pick from. */
  prices: PriceTable | null;
  school: SchoolFacts;
  students: number | null;
};

function listOffers({ prices: table, school, students }: Offering) {
  if (students === null || !table || !canPay(school)) {
    return null;
  }

  const prices = findPrices(table, getPriceCurrency(school.place));

  // With nobody in it yet it pays for one, and that's still nobody to name.
  return CONTRACT_PLANS.schools.map((plan) => ({
    ...quoteMonth({ plan, prices, students }),
    students,
  }));
}

/** A card has it in its own bill, and a network's schools don't pick for themselves. */
function findMore({ prices: table, school: { id, kind, place, plan }, students }: Offering) {
  const isTheirs = plan.signedById === id && kind !== "network" && !plan.isCard;

  if (
    students === null ||
    !table ||
    !isTheirs ||
    plan.state !== "active" ||
    plan.name !== "school"
  ) {
    return null;
  }

  const prices = findPrices(table, getPriceCurrency(place));
  const { amount, currency } = quoteMonth({ plan: "schoolAndLessons", prices, students });
  return { amount, currency };
}

/** What was agreed with us and what's owed, for whoever handles the school's money and nobody else. */
export const seeContract = defineSchoolRead({
  area: "money",
  input: z.strictObject({ schoolId: uuidSchema() }),
  load: async ({ schoolId }) => {
    const [surroundings, prices] = await Promise.all([
      readPlanSurroundings(schoolId),
      findPriceTable(),
    ]);

    return { ...surroundings, prices };
  },
  name: "seeContract",
  output: outputSchema,
  run: async ({ db, loaded: { countInside, networkName, prices, schoolCount }, now, school }) => {
    const { plan, timeZone } = school;
    const today = getIsoDay({ now, timeZone });
    const isLent = plan.signedById !== null && plan.signedById !== school.id;

    const row = await findContract(db, plan.subscriptionId);

    const own =
      school.kind === "network"
        ? countInside(row?.coveredIds ?? [])
        : await countStudents(db, { now, school });

    const until =
      plan.state === "active" && plan.endsAt
        ? getIsoDay({ now: new Date(plan.endsAt.getTime() - 1), timeZone })
        : null;

    return {
      contract: toContract({ row, schoolCount, today }),
      daysLeft: until ? daysBetweenIsoDays({ from: today, to: until }) + 1 : null,
      ends: toEnds(school),
      firstChargeOn: isOwnTrial(school)
        ? getFirstCharge({ now, timeZone, trialEndsAt: plan.endsAt }).on
        : null,
      hadNoDays: plan.isTrial && Boolean(row && isWithoutDays(row)),
      isCard: plan.isCard,
      isTrial: plan.isTrial,
      lentBy: isLent ? networkName : null,
      more: findMore({ prices, school, students: own }),
      nextOn: plan.nextStartsAt && getIsoDay({ now: plan.nextStartsAt, timeZone }),
      offers: listOffers({ prices, school, students: own }),
      plan: plan.name,
      state: plan.state,
      students: own,
      until,
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
