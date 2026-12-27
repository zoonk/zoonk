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

/** Nothing new changes in a school whose plan is over, so all that goes on is what somebody had begun. */
const IS_OVER: ReadonlySet<SchoolPlan["state"]> = new Set(["closed", "readOnly"]);

/**
 * Null while a plan that's paid runs, which never stops, and for a trial with something left. One that's over has
 * none, whoever paid.
 */
export function readAiStop({
  now,
  plan,
  stored,
}: {
  now: Date;
  plan: SchoolPlan;
  stored: unknown;
}): AiStop | null {
  if (IS_OVER.has(plan.state)) {
    return { at: now, trialId: plan.subscriptionId, until: new Date(now.getTime() + MS_PER_DAY) };
  }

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
