import { addIsoDays } from "@zoonk/utils/calendar-day";
import { z } from "zod";

const monthNumber = z.int().min(1).max(12);
const LAST_DAY = 31;
const LAST_NTH = 4;
const SATURDAY = 6;

export const weekdaySchema = z.int().min(0).max(SATURDAY).describe("Sunday is 0");

/** Feasts that follow the moon are listed by date, since each country announces its own. */
export const dateRuleSchema = z.union([
  z.strictObject({ day: z.int().min(1).max(LAST_DAY), month: monthNumber }),
  z.strictObject({
    month: monthNumber,
    nth: z
      .union([z.literal(-1), z.int().min(1).max(LAST_NTH)])
      .describe("-1 is the last of the month"),
    weekday: weekdaySchema,
  }),
  z.strictObject({ daysAfterEaster: z.int() }),
  z.strictObject({ dates: z.array(z.iso.date()).min(1) }),
]);
export type DateRule = z.infer<typeof dateRuleSchema>;

const DAYS_IN_A_WEEK = 7;

function toIsoDay({ day, month, year }: { day: number; month: number; year: number }): string {
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
}

export function getWeekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

function findNthWeekday(rule: {
  month: number;
  nth: number;
  weekday: number;
  year: number;
}): string {
  if (rule.nth === -1) {
    const last = toIsoDay({ day: 0, month: rule.month + 1, year: rule.year });
    const back = (getWeekday(last) - rule.weekday + DAYS_IN_A_WEEK) % DAYS_IN_A_WEEK;
    return addIsoDays({ day: last, days: -back });
  }

  const first = toIsoDay({ day: 1, month: rule.month, year: rule.year });
  const ahead = (rule.weekday - getWeekday(first) + DAYS_IN_A_WEEK) % DAYS_IN_A_WEEK;
  return addIsoDays({ day: first, days: ahead + (rule.nth - 1) * DAYS_IN_A_WEEK });
}

/* oxlint-disable eslint/no-magic-numbers, eslint/id-length -- the published algorithm's own terms: https://en.wikipedia.org/wiki/Date_of_Easter#Anonymous_Gregorian_algorithm */
function findEaster(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;

  const d =
    (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;

  const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7;
  const f = d + e - 7 * Math.floor((a + 11 * d + 22 * e) / 451) + 114;
  return toIsoDay({ day: (f % 31) + 1, month: Math.floor(f / 31), year });
}
/* oxlint-enable eslint/no-magic-numbers, eslint/id-length */

/** Every day a rule falls on in a calendar year; none when its dates for that year aren't out yet. */
export function findDates({ rule, year }: { rule: DateRule; year: number }): string[] {
  if ("dates" in rule) {
    return rule.dates.filter((date) => date.startsWith(`${year}-`));
  }

  if ("daysAfterEaster" in rule) {
    return [addIsoDays({ day: findEaster(year), days: rule.daysAfterEaster })];
  }

  if ("nth" in rule) {
    return [findNthWeekday({ ...rule, year })];
  }

  return [toIsoDay({ ...rule, year })];
}
