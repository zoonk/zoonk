import { toIsoDay } from "@zoonk/utils/calendar-day";
import { z } from "zod";
import { ceilingSchema } from "../../money/_utils/read-ceiling";
import {
  cardPlanSchema,
  contractPlanSchema,
  monthSchema,
  noPlanSchema,
  type seeBill,
} from "../../money/see-bill";

const daySchema = z.iso.date();
const momentSchema = z.iso.datetime();
const monthTextSchema = monthSchema.extend({ firstDay: daySchema, lastDay: daySchema });

/** The bill as JSON holds it. */
export const billTextSchema = z.object({
  bills: z.array(monthTextSchema),
  ceiling: ceilingSchema.extend({ until: momentSchema.nullable() }).nullable(),
  currency: z.string(),
  month: monthTextSchema.nullable(),
  offerCents: z.int().nonnegative(),
  people: z.int().nonnegative(),
  plan: z.discriminatedUnion("kind", [
    noPlanSchema,
    cardPlanSchema.extend({
      contractOn: daySchema
        .nullable()
        .describe("The first day of the contract that comes after it"),
      endsAt: momentSchema.nullable(),
      monthEndsAt: momentSchema.nullable(),
      paidBy: momentSchema.nullable(),
    }),
    contractPlanSchema.extend({
      endsOn: daySchema
        .nullable()
        .describe("Null once it passed: it goes on until our team ends it"),
    }),
  ]),
});

type Bill = z.output<typeof seeBill.output>;
type BillText = z.output<typeof billTextSchema>;

function toMoment(moment: Date | null): string | null {
  return moment?.toISOString() ?? null;
}

function toDay(day: Date | null): string | null {
  return day && toIsoDay(day);
}

function toMonthText(month: z.output<typeof monthSchema>): z.output<typeof monthTextSchema> {
  return { ...month, firstDay: toIsoDay(month.firstDay), lastDay: toIsoDay(month.lastDay) };
}

function toPlanText(plan: Bill["plan"]): BillText["plan"] {
  if (plan.kind === "card") {
    return {
      ...plan,
      contractOn: toDay(plan.contractOn),
      endsAt: toMoment(plan.endsAt),
      monthEndsAt: toMoment(plan.monthEndsAt),
      paidBy: toMoment(plan.paidBy),
    };
  }

  return plan.kind === "contract" ? { ...plan, endsOn: toDay(plan.endsOn) } : plan;
}

export function toBillText({ bills, ceiling, month, plan, ...bill }: Bill): BillText {
  return {
    ...bill,
    bills: bills.map((earlier) => toMonthText(earlier)),
    ceiling: ceiling && { ...ceiling, until: toMoment(ceiling.until) },
    month: month && toMonthText(month),
    plan: toPlanText(plan),
  };
}
