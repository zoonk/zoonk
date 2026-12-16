import { type PlanSettings, type PracticeAmount } from "./plan-state";
import { toIsoDate } from "./plan-date";

/** A choice with an `until` holds through that local day, then the usual comes back on its own. */
function holds({ today, until }: { today: Date; until: string | null }): boolean {
  return until === null || toIsoDate(today) <= until;
}

/** The practice that closes the learner's sets on `today`, a UTC-midnight label of their day. */
export function readPracticeAmount({
  settings,
  today,
}: {
  settings: Pick<PlanSettings, "practice">;
  today: Date;
}): PracticeAmount {
  const { amount, until } = settings.practice;
  return holds({ today, until }) ? amount : "usual";
}

/** Whether the learner turned the daily review off for `today`. */
export function isReviewOff({
  settings,
  today,
}: {
  settings: Pick<PlanSettings, "review">;
  today: Date;
}): boolean {
  const { off, until } = settings.review;
  return off && holds({ today, until });
}
