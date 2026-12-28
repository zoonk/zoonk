import { toIsoDate } from "./plan-date";
import { type PlanSettings } from "./plan-state";

/** Whether the learner turned the daily review off for `today`: with an `until`, through that local day. */
export function isReviewOff({
  settings,
  today,
}: {
  settings: Pick<PlanSettings, "review">;
  today: Date;
}): boolean {
  const { off, until } = settings.review;
  return off && (until === null || toIsoDate(today) <= until);
}
