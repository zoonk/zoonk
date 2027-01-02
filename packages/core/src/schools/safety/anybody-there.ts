import { getIsoDay } from "@zoonk/utils/calendar-day";
import { type QuietHours, afterQuietHours } from "../messages/quiet-hours";
import { type CalendarDay } from "../places/calendar";
import { hasClasses } from "../places/cycle";

/** Whether an adult at school could come to a student now: it has classes today, and isn't quiet for the night. */
export function isAnybodyThere({
  calendar,
  now,
  quiet,
  timeZone,
}: {
  calendar: readonly CalendarDay[];
  now: Date;
  quiet: QuietHours;
  timeZone: string;
}): boolean {
  const today = getIsoDay({ now, timeZone });
  const isOpen = calendar.some((day) => day.date === today && hasClasses(day));

  return isOpen && afterQuietHours({ now, quiet, timeZone }).getTime() === now.getTime();
}
