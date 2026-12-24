import { z } from "zod";

const KEPT_MONTHS = 24;

const monthSchema = z.object({
  /** Class lists someone took. */
  attendance: z.int(),
  messages: z.int(),
  /** `2027-05`, by the school's own clock. */
  month: z.string(),
  /** In a class on the last day that was counted. */
  students: z.int(),
  /** Lessons, tests and other work students finished. */
  work: z.int(),
});

export type MonthlyUse = z.output<typeof monthSchema>;

/** The months kept on a school, the last one first. */
export function readMonthlyUse(stored: unknown): MonthlyUse[] {
  return z.array(monthSchema).parse(stored);
}

export function addMonth(months: readonly MonthlyUse[], counted: MonthlyUse): MonthlyUse[] {
  return [counted, ...months.filter(({ month }) => month !== counted.month)]
    .toSorted((a, b) => b.month.localeCompare(a.month))
    .slice(0, KEPT_MONTHS);
}
