import { addIsoDays } from "@zoonk/utils/calendar-day";

/** So many days from today, or from the first day of a year still to come: schools plan it in the holidays before. */
export function getDayAhead({
  days,
  starts,
  today,
}: {
  days: number;
  /** The year's first day. */
  starts: string;
  today: string;
}): string {
  return addIsoDays({ day: starts > today ? starts : today, days });
}
