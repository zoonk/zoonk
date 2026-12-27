import { addIsoDays, parseIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { z } from "zod";
import { type SchoolPlan, getLastDays } from "../plans/school-plan";

const storedSchema = z.object({
  at: z.coerce.date(),
  /** The trial it was about. A school that pays by now starts over. */
  trialId: z.string().nullable(),
  until: z.coerce.date(),
});

export type AiStop = z.output<typeof storedSchema>;

/** Only a plan that's paid has no fixed amount. A school without one is held like a trial. */
export function isPaid({
  isTrial,
  isUnpaid,
  name,
}: Pick<SchoolPlan, "isTrial" | "isUnpaid" | "name">): boolean {
  return name !== null && !isTrial && !isUnpaid;
}

/** The first moment nothing of the school's changes anymore. Null while its plan still works. */
function getOverAt(plan: SchoolPlan, timeZone: string): Date | null {
  if (!plan.endsAt || (plan.state !== "closed" && plan.state !== "readOnly")) {
    return null;
  }

  const { worksUntil } = getLastDays({ ...plan, endsAt: plan.endsAt, timeZone });

  return getStartOfLocalDay({
    localDate: parseIsoDay(addIsoDays({ day: worksUntil, days: 1 })),
    timeZone,
  });
}

/**
 * Null while a plan that's paid runs, which never stops, and for a trial with something left. One that's over has
 * none, whoever paid.
 */
export function readAiStop({
  now,
  plan,
  stored,
  timeZone,
}: {
  now: Date;
  plan: SchoolPlan;
  stored: unknown;
  timeZone: string;
}): AiStop | null {
  const stop = storedSchema.nullable().parse(stored);
  const isSame = !isPaid(plan) && stop?.trialId === plan.subscriptionId;

  if (stop && isSame && stop.until > now) {
    return stop;
  }

  const at = getOverAt(plan, timeZone);
  return at && { at, trialId: plan.subscriptionId, until: new Date(now.getTime() + MS_PER_DAY) };
}

/**
 * Whether a model may still be asked. What somebody began before the money ended is finished, that day: a lesson, a
 * reading, a text.
 */
export function hasAiLeft({
  aiStop,
  now,
  startedAt = null,
}: {
  aiStop: AiStop | null;
  now: Date;
  startedAt?: Date | null;
}): boolean {
  return (
    !aiStop ||
    (startedAt !== null &&
      startedAt <= aiStop.at &&
      now.getTime() - aiStop.at.getTime() < MS_PER_DAY)
  );
}
