import { toIsoDay } from "@zoonk/utils/calendar-day";
import { z } from "zod";
import { ceilingSchema } from "../../money/_utils/read-ceiling";
import {
  cardPlanSchema,
  contractPlanSchema,
  monthSchema,
  nextSchema,
  noPlanSchema,
  receivedSchema,
  type seeBill,
} from "../../money/see-bill";

const daySchema = z.iso.date();
const momentSchema = z.iso.datetime();
const daysSchema = z.object({ firstDay: daySchema, lastDay: daySchema });

const monthTextSchema = monthSchema.extend({
  ...daysSchema.shape,
  closedDays: z
    .array(daysSchema)
    .describe("Days a card that failed closed the plan, which nobody pays for"),
});

const nextTextSchema = nextSchema
  .extend({ startsOn: daySchema })
  .nullable()
  .describe("What was agreed for after this plan, which has its place from its first day");

/** The bill as JSON holds it. */
export const billTextSchema = z.object({
  bills: z.array(monthTextSchema),
  ceiling: ceilingSchema.extend({ until: momentSchema.nullable() }).nullable(),
  currency: z.string(),
  month: monthTextSchema.nullable(),
  offerCents: z.int().nonnegative(),
  people: z.int().nonnegative(),
  plan: z.discriminatedUnion("kind", [
    noPlanSchema.extend({ next: nextTextSchema }),
    cardPlanSchema.extend({
      endsAt: momentSchema.nullable(),
      isLastDay: z
        .boolean()
        .describe(
          "It ended today and works until midnight. One paid by card today starts tomorrow",
        ),
      isPaused: z
        .boolean()
        .describe("The card failed for a week, so nothing new starts until it's paid"),
      monthEndsAt: momentSchema.nullable(),
      next: nextTextSchema,
      paidBy: momentSchema
        .nullable()
        .describe("When it closes, or closed, unless the card is paid"),
    }),
    contractPlanSchema.extend({
      endsOn: daySchema
        .nullable()
        .describe(
          "The last day of this price. Null once it passed: it goes on until our team ends it",
        ),
      next: nextTextSchema,
    }),
  ]),
  received: z
    .array(receivedSchema.extend({ paidOn: daySchema, startsOn: daySchema.nullable() }))
    .describe("Money that came and isn't on a bill yet"),
});

type Bill = z.output<typeof seeBill.output>;
type BillText = z.output<typeof billTextSchema>;

function toMoment(moment: Date | null): string | null {
  return moment?.toISOString() ?? null;
}

function toDay(day: Date | null): string | null {
  return day && toIsoDay(day);
}

function toDays({ firstDay, lastDay }: { firstDay: Date; lastDay: Date }) {
  return { firstDay: toIsoDay(firstDay), lastDay: toIsoDay(lastDay) };
}

function toMonthText(month: z.output<typeof monthSchema>): z.output<typeof monthTextSchema> {
  const { closedDays } = month;
  return { ...month, ...toDays(month), closedDays: closedDays.map((days) => toDays(days)) };
}

function toNext(next: z.output<typeof nextSchema> | null) {
  return next && { ...next, startsOn: toIsoDay(next.startsOn) };
}

function toPlanText(plan: Bill["plan"]): BillText["plan"] {
  if (plan.kind === "card") {
    return {
      ...plan,
      endsAt: toMoment(plan.endsAt),
      monthEndsAt: toMoment(plan.monthEndsAt),
      next: toNext(plan.next),
      paidBy: toMoment(plan.paidBy),
    };
  }

  const next = toNext(plan.next);

  return plan.kind === "contract"
    ? { ...plan, endsOn: toDay(plan.endsOn), next }
    : { ...plan, next };
}

export function toBillText({ bills, ceiling, month, plan, received, ...bill }: Bill): BillText {
  return {
    ...bill,
    bills: bills.map((earlier) => toMonthText(earlier)),
    ceiling: ceiling && { ...ceiling, until: toMoment(ceiling.until) },
    month: month && toMonthText(month),
    plan: toPlanText(plan),
    received: received.map(({ paidOn, startsOn, ...one }) => ({
      ...one,
      paidOn: toIsoDay(paidOn),
      startsOn: toDay(startsOn),
    })),
  };
}
