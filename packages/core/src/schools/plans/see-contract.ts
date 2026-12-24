import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { addMonths } from "../../contracts/payment-days";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { openOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { readPlanSurroundings } from "./plan-lender";
import { READ_ONLY_AFTER_DAYS, TAKEN_AFTER_DAYS } from "./school-plan";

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
  /** When it's over: the last day everything works, and the last day it can be read and taken. */
  ends: z.object({ endedOn: day, readUntil: day, worksUntil: day }).nullable(),
  /** The network that lends it, by name. */
  lentBy: z.string().nullable(),
  plan: z.enum(["school", "schoolAndLessons"]).nullable(),
  state: z.enum(["active", "closed", "none", "notice", "readOnly"]),
  students: z.number().nullable(),
  /** The last day of a plan that hasn't ended. Null for one that renews. */
  until: day.nullable(),
});

export type SchoolContract = z.output<typeof outputSchema>;

function toIsoDay(date: Date): string {
  return date.toISOString().slice(0, "YYYY-MM-DD".length);
}

/** None picked is all of them. */
function countCovered(coveredIds: readonly string[], schoolCount: number): number {
  return coveredIds.length > 0 ? coveredIds.length : schoolCount;
}

async function readContract({
  db,
  schoolCount,
  subscriptionId,
  today,
}: {
  db: SchoolsDb;
  schoolCount: number;
  subscriptionId: string | null;
  today: string;
}): Promise<z.input<typeof contractSchema> | null> {
  const row = subscriptionId
    ? await db.organizationContract.findFirst({
        select: {
          coveredIds: true,
          currency: true,
          endsOn: true,
          fileUrl: true,
          id: true,
          payments: {
            orderBy: { dueOn: "asc" },
            select: { amount: true, dueOn: true, fileUrl: true, id: true, paidOn: true },
          },
          people: true,
          price: true,
          startsOn: true,
        },
        where: { subscriptionId },
      })
    : null;

  if (!row?.startsOn || !row.endsOn) {
    return null;
  }

  const [startsOn, endsOn] = [toIsoDay(row.startsOn), toIsoDay(row.endsOn)];

  const payments = row.payments.map(({ amount, dueOn, fileUrl, id, paidOn }) => ({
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

function toEnds({ plan: { endsAt, state }, timeZone }: SchoolFacts) {
  if (!endsAt || state === "active" || state === "none") {
    return null;
  }

  const endedOn = getIsoDay({ now: new Date(endsAt.getTime() - 1), timeZone });

  return {
    endedOn,
    readUntil: addIsoDays({ day: endedOn, days: TAKEN_AFTER_DAYS }),
    worksUntil: addIsoDays({ day: endedOn, days: READ_ONLY_AFTER_DAYS }),
  };
}

/** What was agreed with us and what's owed, for whoever handles the school's money and nobody else. */
export const seeContract = defineSchoolRead({
  area: "money",
  input: z.strictObject({ schoolId: uuidSchema() }),
  load: ({ schoolId }) => readPlanSurroundings(schoolId),
  name: "seeContract",
  output: outputSchema,
  run: async ({ db, loaded: { networkName, schoolCount, studentsInside }, now, school }) => {
    const { plan, timeZone } = school;
    const today = getIsoDay({ now, timeZone });
    const isLent = plan.signedById !== null && plan.signedById !== school.id;

    const own =
      school.kind === "network"
        ? studentsInside
        : await db.enrollment.count({
            where: { ...openOn({ now, schools: [school] }), kind: "main" },
          });

    return {
      contract: await readContract({ db, schoolCount, subscriptionId: plan.subscriptionId, today }),
      ends: toEnds(school),
      lentBy: isLent ? networkName : null,
      plan: plan.name,
      state: plan.state,
      students: own,
      until:
        plan.state === "active" && plan.endsAt
          ? getIsoDay({ now: new Date(plan.endsAt.getTime() - 1), timeZone })
          : null,
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
