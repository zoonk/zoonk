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
  const rule = rules.findLast((one) => one.from <= from);

  if (!dates[0] || joined > dates[0] || !rule) {
    return 0;
  }

  return rule.enrollmentIds.length === 0 || rule.enrollmentIds.includes(enrollmentId)
    ? rule.minutes
    : 0;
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
