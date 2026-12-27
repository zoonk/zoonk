import { MS_PER_DAY } from "@zoonk/utils/date";
import { z } from "zod";
import { type SchoolPlan } from "../plans/school-plan";

const storedSchema = z.object({
  at: z.coerce.date(),
  /** The trial it was about. A school that pays by now starts over. */
  trialId: z.string().nullable(),
  until: z.coerce.date(),
});

export type AiStop = z.output<typeof storedSchema>;

/** Only a plan that's paid has no fixed amount. A school without one is held like a trial. */
export function isPaid({ isTrial, name }: Pick<SchoolPlan, "isTrial" | "name">): boolean {
  return name !== null && !isTrial;
}

/** Null for a plan that's paid, which never stops, and for a trial with something left this month. */
export function readAiStop({
  now,
  plan,
  stored,
}: {
  now: Date;
  plan: SchoolPlan;
  stored: unknown;
}): AiStop | null {
  const stop = storedSchema.nullable().parse(stored);
  const isSame = !isPaid(plan) && stop?.trialId === plan.subscriptionId;
  return stop && isSame && stop.until > now ? stop : null;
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
