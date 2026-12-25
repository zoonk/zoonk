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

const momentSchema = z.iso.datetime();
const monthTextSchema = monthSchema.extend({ endsAt: momentSchema, startsAt: momentSchema });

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
    cardPlanSchema.extend({ endsAt: momentSchema.nullable(), paidBy: momentSchema.nullable() }),
    contractPlanSchema.extend({ endsOn: z.iso.date().nullable() }),
  ]),
});

type Bill = z.output<typeof seeBill.output>;
type BillText = z.output<typeof billTextSchema>;

function toMoment(moment: Date | null): string | null {
  return moment?.toISOString() ?? null;
}

function toMonthText(month: z.output<typeof monthSchema>): z.output<typeof monthTextSchema> {
  return { ...month, endsAt: month.endsAt.toISOString(), startsAt: month.startsAt.toISOString() };
}

function toPlanText(plan: Bill["plan"]): BillText["plan"] {
  if (plan.kind === "card") {
    return { ...plan, endsAt: toMoment(plan.endsAt), paidBy: toMoment(plan.paidBy) };
  }

  return plan.kind === "contract"
    ? { ...plan, endsOn: plan.endsOn && toIsoDay(plan.endsOn) }
    : plan;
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
