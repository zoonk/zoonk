import { useDayWords } from "@/components/given/day";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { daysBetween } from "@zoonk/utils/calendar-day";
import { formatIsoDate } from "@zoonk/utils/date-format";

/** Farther than this the month says enough. */
const DAYS_BY_DAY = 300;

/** Under a cover: “Thu”, “Jan 7” or “Dec 2029”. What passed its day is for today. */
export function RequiredDay({ day, today }: { day: string; today: string }) {
  const locale = useAppLocale();
  const words = useDayWords(new Date(today));
  const away = daysBetween(new Date(today), new Date(day));

  return (
    <time className="ms-auto shrink-0 font-mono" dateTime={day}>
      {away > DAYS_BY_DAY
        ? formatIsoDate({ isoDate: day, locale, role: "rowMonth", today, year: "always" })
        : words(new Date(away < 0 ? today : day))}
    </time>
  );
}
