import { MAX_SUGGESTED_DAILY_MINUTES } from "../daily-minutes";
import { MINUTES_STEP } from "./daily-time-plans";
import { type FocusTarget } from "./focus-targets";
import { addDays, daysBetween, toIsoDate } from "./plan-calendar";
import { type PlannedItem } from "./plan-items";

type Planned = { items: readonly Pick<PlannedItem, "kind" | "minutes" | "skillId" | "status">[] };

/** Less than a minute more is rounding, not more of an area. */
const MIN_MINUTES_GAINED = 1;

/** Past a year, a later date is no answer a learner can use. */
const MAX_DAYS_LATER = 365;

export type FocusRemedy = { date: string } | { minutes: number };

/** Minutes, not rows: a stand-in is one row whatever share of its lessons fits. */
function sumFocusMinutes({ built, target }: { built: Planned; target: FocusTarget }): number {
  return built.items.reduce(
    (total, item) =>
      item.kind === "lesson" && item.status === "todo" && target.skillIds.has(item.skillId ?? "")
        ? total + item.minutes
        : total,
    0,
  );
}

function getsMore({
  built,
  now,
  targets,
}: {
  built: Planned;
  now: readonly number[];
  targets: readonly FocusTarget[];
}): boolean {
  return targets.every(
    (target, index) => sumFocusMinutes({ built, target }) >= (now[index] ?? 0) + MIN_MINUTES_GAINED,
  );
}

/**
 * More time a day can fit less of an area (a weekly event takes a study day), so every time up to
 * the most we suggest (R26) is tried in order, after a first try at that most rules all of them out.
 */
function findMinutes({
  builtAt,
  dailyMinutes,
  fits,
}: {
  builtAt: (dailyMinutes: number) => Planned;
  dailyMinutes: number;
  fits: (built: Planned) => boolean;
}): number | null {
  if (dailyMinutes >= MAX_SUGGESTED_DAILY_MINUTES || !fits(builtAt(MAX_SUGGESTED_DAILY_MINUTES))) {
    return null;
  }

  const first = (Math.floor(dailyMinutes / MINUTES_STEP) + 1) * MINUTES_STEP;

  const times = Array.from(
    { length: (MAX_SUGGESTED_DAILY_MINUTES - first) / MINUTES_STEP + 1 },
    (_, index) => first + index * MINUTES_STEP,
  );

  return times.find((minutes) => fits(builtAt(minutes))) ?? null;
}

/** Halves toward the earliest later date that fits, from one that does. */
function narrowDate({
  fits,
  fitting,
  short,
}: {
  fits: (date: Date) => boolean;
  fitting: Date;
  short: Date;
}): Date {
  const gap = daysBetween(short, fitting);

  if (gap <= 1) {
    return fitting;
  }

  const middle = addDays(short, Math.floor(gap / 2));

  return fits(middle)
    ? narrowDate({ fits, fitting: middle, short })
    : narrowDate({ fits, fitting, short: middle });
}

function findDate({
  builtBy,
  end,
  fits,
  targetDate,
}: {
  builtBy: (targetDate: Date) => Planned;
  end: Date | null;
  fits: (built: Planned) => boolean;
  targetDate: Date;
}): Date | null {
  const latest = end && end > targetDate ? end : addDays(targetDate, MAX_DAYS_LATER);
  const fitsBy = (date: Date) => fits(builtBy(date));

  return fitsBy(latest) ? narrowDate({ fits: fitsBy, fitting: latest, short: targetDate }) : null;
}

/**
 * What brings more of the focused areas into a plan short on time: the least daily time that does,
 * or else a later end date at the learner's time. Null when neither does. Every answer is a plan
 * this built and checked.
 */
export function findFocusRemedy({
  builtAt,
  builtBy,
  dailyMinutes,
  end,
  targetDate,
  targets,
}: {
  builtAt: (dailyMinutes: number) => Planned;
  builtBy: ((targetDate: Date) => Planned) | null;
  dailyMinutes: number;
  /** When the whole plan fits at the learner's time, if they study everything. */
  end: Date | null;
  targetDate: Date | null;
  targets: readonly FocusTarget[];
}): FocusRemedy | null {
  if (targets.length === 0) {
    return null;
  }

  const built = builtAt(dailyMinutes);
  const now = targets.map((target) => sumFocusMinutes({ built, target }));
  const fits = (plan: Planned) => getsMore({ built: plan, now, targets });
  const minutes = findMinutes({ builtAt, dailyMinutes, fits });

  if (minutes !== null) {
    return { minutes };
  }

  const date = builtBy && targetDate && findDate({ builtBy, end, fits, targetDate });
  return date ? { date: toIsoDate(date) } : null;
}
