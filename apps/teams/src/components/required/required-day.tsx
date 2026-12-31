import { useDayWords } from "@/components/given/day";
import { daysBetween } from "@zoonk/utils/calendar-day";
import { useFormatter } from "next-intl";

/** Farther than this the month says enough. */
const DAYS_BY_DAY = 300;

/** Under a cover: “Thu”, “Jan 7” or “Dec 2029”. */
export function RequiredDay({ day, today }: { day: string; today: string }) {
  const format = useFormatter();
  const words = useDayWords(new Date(today));
  const date = new Date(day);

  return (
    <time className="ms-auto shrink-0 font-mono" dateTime={day}>
      {daysBetween(new Date(today), date) > DAYS_BY_DAY
        ? format.dateTime(date, { month: "short", timeZone: "UTC", year: "numeric" })
        : words(date)}
    </time>
  );
}
