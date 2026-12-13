import { isPlanConflictError } from "@zoonk/core/plans/plan-conflict";
import { type PlanStepOutcome } from "./plan-conflict-retry";

export async function catchPlanConflict<T>(run: () => Promise<T>): Promise<PlanStepOutcome<T>> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- Every rejection is rethrown below except a plan conflict, which the caller retries.
  const [result] = await Promise.allSettled([run()]);

  if (result.status === "fulfilled") {
    return { conflict: false, value: result.value };
  }

  const reason: unknown = result.reason;

  if (isPlanConflictError(reason)) {
    return { conflict: true };
  }

  throw reason;
}
