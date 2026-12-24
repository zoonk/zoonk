import { addIsoDays } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { getWeekday } from "../places/date-rules";

/** A short lesson for everybody, before the class has a week to go by. */
const FIRST_FOR_EACH = 5;
/** Under what the class usually does, so an ordinary week gets there. */
const SHARE_OF_USUAL = 0.8;
const ROUND_TO = 10;
/** The meter moves in steps this big, so nobody can tell whose answer moved it. */
const STEPS = 20;

/** The first day of the school's week: the one after its longest rest. `week` has 0 for Sunday. */
export function getWeekStart({ day, week }: { day: string; week: readonly number[] }): string {
  const back = Array.from({ length: DAYS_PER_WEEK }, (_, index) => index + 1);

  const restBefore = (weekday: number) =>
    back.findIndex((days) => week.includes((weekday - days + DAYS_PER_WEEK) % DAYS_PER_WEEK));

  const [first = 1] = week.toSorted((a, b) => restBefore(b) - restBefore(a) || a - b);
  return addIsoDays({ day, days: -((getWeekday(day) - first + DAYS_PER_WEEK) % DAYS_PER_WEEK) });
}

/** How many right answers this week's goal asks for, from what the class did in the weeks before it. */
export function pickGoal({
  before,
  students,
}: {
  before: readonly number[];
  students: number;
}): number {
  const weeks = before.filter((count) => count > 0).toSorted((a, b) => a - b);
  // The middle one, and of two the smaller.
  const usual = weeks[Math.floor((weeks.length - 1) / 2)] ?? students * FIRST_FOR_EACH;
  return Math.max(ROUND_TO, Math.floor((usual * SHARE_OF_USUAL) / ROUND_TO) * ROUND_TO);
}

/** How full the meter is, from 0 to 1. It's full only once they got there. */
export function toShare({ count, goal }: { count: number; goal: number }): number {
  return Math.min(STEPS, Math.floor((count / goal) * STEPS)) / STEPS;
}
