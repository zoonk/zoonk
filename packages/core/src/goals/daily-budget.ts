import { MAX_PICKABLE_DAILY_MINUTES, MIN_DAILY_MINUTES } from "../plans/daily-minutes";
import { type GoalCreateInput } from "./goal-contract";

const MINUTES_STEP = 5;

const MAIN_GOAL_WEIGHT = 2;

export function splitDailyBudget({ budget, count }: { budget: number; count: number }): number[] {
  if (count <= 1) {
    return count === 1 ? [budget] : [];
  }

  const share = budget / (MAIN_GOAL_WEIGHT + count - 1);
  const other = Math.max(MIN_DAILY_MINUTES, Math.floor(share / MINUTES_STEP) * MINUTES_STEP);
  const main = Math.max(MIN_DAILY_MINUTES, budget - other * (count - 1));

  return [main, ...Array.from({ length: count - 1 }, () => other)];
}

export type DaySplit = { mine: number; others: number; rest: number };

/**
 * What the goal at `place` (the main one is 0) gets of the day the goals typed together share, and
 * the others' time together. Null for a goal typed alone.
 */
export function getDaySplit({
  budget,
  count,
  place,
}: {
  budget: number;
  count: number;
  place: number;
}): DaySplit | null {
  if (count < 2) {
    return null;
  }

  const shares = splitDailyBudget({ budget, count });
  const mine = shares[place] ?? budget;

  return { mine, others: count - 1, rest: shares.reduce((sum, share) => sum + share, 0) - mine };
}

export function getGoalShare({
  budget,
  count,
  place,
}: {
  budget: number;
  count: number;
  place: number;
}): number {
  return splitDailyBudget({ budget, count })[place] ?? budget;
}

/** Each goal typed together gets at least the minimum, so the day they share holds that much each. */
export function getLeastDailyBudget(count: number): number {
  return Math.max(1, count) * MIN_DAILY_MINUTES;
}

/**
 * The least day's time that gives the goal at `place` (the main one is 0) exactly `minutes`: a time
 * worked out for that goal alone, as the day the goals typed with it share. Null when that day would
 * be longer than a day's time can be saved.
 */
export function getBudgetForGoal({
  count,
  minutes,
  place,
}: {
  count: number;
  minutes: number;
  place: number;
}): number | null {
  const least = Math.max(minutes, getLeastDailyBudget(count));

  const budgets = Array.from(
    { length: Math.max(1, count) * (minutes / MINUTES_STEP) + 1 },
    (_, index) => least + index * MINUTES_STEP,
  );

  const day =
    budgets.find((budget) => splitDailyBudget({ budget, count })[place] === minutes) ?? least;

  return day > MAX_PICKABLE_DAILY_MINUTES ? null : day;
}

type DayTooShort = { goals: number; minutes: number; status: "dayTooShort" };

export function assignDailyMinutes(input: GoalCreateInput): number[] | DayTooShort {
  if (input.goals.length === 1) {
    return [input.goals[0]?.dailyMinutes ?? input.dailyMinutes];
  }

  const shared = input.goals.filter((goal) => goal.dailyMinutes === undefined).length;
  const explicit = input.goals.reduce((total, goal) => total + (goal.dailyMinutes ?? 0), 0);
  const minimum = explicit + shared * MIN_DAILY_MINUTES;

  if (input.dailyMinutes < minimum) {
    return { goals: input.goals.length, minutes: minimum, status: "dayTooShort" };
  }

  const remaining = input.dailyMinutes - explicit;
  const split = splitDailyBudget({ budget: remaining, count: shared });

  return input.goals.map((goal, index) => {
    const sharedBefore = input.goals
      .slice(0, index)
      .filter((other) => other.dailyMinutes === undefined);

    return goal.dailyMinutes ?? split[sharedBefore.length] ?? remaining;
  });
}
