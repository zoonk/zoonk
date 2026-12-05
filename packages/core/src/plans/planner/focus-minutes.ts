import { MAX_SUGGESTED_DAILY_MINUTES } from "../daily-minutes";
import { type BuiltPlan } from "./build-plan";
import { MINUTES_STEP, narrowFit } from "./daily-time-plans";
import { type FocusTarget } from "./focus-targets";

function countFocusLessons({
  built,
  targets,
}: {
  built: BuiltPlan;
  targets: readonly FocusTarget[];
}): number {
  return built.items.filter(
    (item) =>
      item.kind === "lesson" &&
      item.status === "todo" &&
      targets.some((target) => target.skillIds.has(item.skillId ?? "")),
  ).length;
}

/**
 * The least daily time, up to the most we suggest (R26), at which the focused areas get more lessons
 * than at the learner's own time. Null when none does: the time each try planned is what fits.
 */
export function findFocusMinutes({
  builtAt,
  dailyMinutes,
  targets,
}: {
  builtAt: (dailyMinutes: number) => BuiltPlan;
  dailyMinutes: number;
  targets: readonly FocusTarget[];
}): number | null {
  if (targets.length === 0 || dailyMinutes >= MAX_SUGGESTED_DAILY_MINUTES) {
    return null;
  }

  const now = countFocusLessons({ built: builtAt(dailyMinutes), targets });

  const fits = (minutes: number) => countFocusLessons({ built: builtAt(minutes), targets }) > now;

  return fits(MAX_SUGGESTED_DAILY_MINUTES)
    ? narrowFit({
        fits,
        fitting: MAX_SUGGESTED_DAILY_MINUTES,
        short: Math.floor(dailyMinutes / MINUTES_STEP) * MINUTES_STEP,
      })
    : null;
}
