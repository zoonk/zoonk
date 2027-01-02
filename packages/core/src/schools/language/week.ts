import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CalendarDay } from "../places/calendar";

const MOST_MINUTES = 300;
export const weeklyRule = z.object({
  enrollmentIds: z.array(uuidSchema()),
  from: z.iso.date(),
  minutes: z.int().min(0).max(MOST_MINUTES),
});
export type WeeklyRule = z.infer<typeof weeklyRule>;
type Day = Pick<CalendarDay, "date" | "kind">;

export function afterWeek(from: string): string {
  return addIsoDays({ day: from, days: DAYS_PER_WEEK });
}

export function classDates(calendar: readonly Day[], from: string): string[] {
  const end = afterWeek(from);

  return calendar.flatMap(({ date, kind }) =>
    date >= from && date < end && (kind === "class" || kind === "make-up") ? [date] : [],
  );
}

export function beginsOn({
  calendar,
  from,
  rules,
  today,
}: {
  calendar: readonly Day[];
  from: string;
  rules: readonly WeeklyRule[];
  today: string;
}): string {
  const days = classDates(calendar, from);
  const late = days.filter((day) => day < today).length > days.length / 2;
  return rules.length > 0 || late || days.length === 0 ? afterWeek(from) : from;
}

const isForAll = ({ enrollmentIds }: WeeklyRule) => enrollmentIds.length === 0;

/** A class's amount: everybody's, or the one some have where nobody else has any. */
export function findClassRule(rules: readonly WeeklyRule[]): WeeklyRule | null {
  return rules.findLast((one) => isForAll(one)) ?? rules.at(-1) ?? null;
}

/** Who has an amount of their own since everybody's was last said. */
export function listOwnAmounts(rules: readonly WeeklyRule[]) {
  const since = rules.slice(rules.findLastIndex((one) => isForAll(one)) + 1);
  const later = (index: number) => since.slice(index + 1).flatMap((one) => one.enrollmentIds);

  return since.flatMap(({ enrollmentIds, minutes }, index) => {
    const own = enrollmentIds.filter((id) => !later(index).includes(id));
    return own.length > 0 ? [{ enrollmentIds: own, minutes }] : [];
  });
}

/**
 * The rules with one more. An amount for everybody is everybody's from then on. One for some goes over it for them
 * alone, so what the others have stays, even when both start the same week.
 */
export function addRule(rules: readonly WeeklyRule[], rule: WeeklyRule): WeeklyRule[] {
  const isReplaced = (one: WeeklyRule) =>
    one.from >= rule.from &&
    (isForAll(rule) ||
      (!isForAll(one) && one.enrollmentIds.every((id) => rule.enrollmentIds.includes(id))));

  return [...rules.filter((one) => !isReplaced(one)), rule];
}

export function askedMinutes({
  dates,
  enrollmentId,
  from,
  joined,
  rules,
}: {
  dates: readonly string[];
  enrollmentId: string;
  from: string;
  joined: string;
  rules: readonly WeeklyRule[];
}): number {
  // Everybody's, or one for some with this student in it: whichever was said last.
  const rule = rules.findLast(
    (one) => one.from <= from && (isForAll(one) || one.enrollmentIds.includes(enrollmentId)),
  );

  return dates[0] && joined <= dates[0] ? (rule?.minutes ?? 0) : 0;
}

export function practiceDays({
  from,
  timeZone,
  works,
}: {
  from: string;
  timeZone: string;
  works: readonly { finishedAt: Date | null; seconds: number | null }[];
}) {
  const days = Array.from({ length: DAYS_PER_WEEK }, (_, index) => ({
    date: addIsoDays({ day: from, days: index }),
    seconds: 0,
  }));

  const dates = new Map(days.map((day) => [day.date, day]));

  for (const { finishedAt, seconds } of works) {
    const day = finishedAt && dates.get(getIsoDay({ now: finishedAt, timeZone }));

    if (day) {
      day.seconds += seconds ?? 0;
    }
  }

  const total = days.reduce((sum, day) => sum + day.seconds, 0);
  return { days, minutes: Math.floor(total / 60) };
}
