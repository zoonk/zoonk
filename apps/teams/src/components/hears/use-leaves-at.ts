import { useFormatIsoDate, useFormatWeekday, useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { daysBetween, toIsoDay } from "@zoonk/utils/calendar-day";
import { formatTimeOfDay } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";

const A_WEEK = 7;
const CLOCK_START = "2026-01-01T".length;
const CLOCK_END = "2026-01-01T09:00".length;

/** "Monday at 9:00 AM", or its date once it's a week away. What it takes is a clock on the wall, written as UTC. */
export function useLeavesAt() {
  const t = useExtracted();
  const locale = useAppLocale();
  const formatDate = useFormatIsoDate();
  const formatWeekday = useFormatWeekday();
  const today = useIsoToday();

  return (leavesAt: Date): string => {
    const day = toIsoDay(leavesAt);
    const isNear = daysBetween(new Date(today), new Date(day)) < A_WEEK;

    const time = formatTimeOfDay({
      locale,
      time: leavesAt.toISOString().slice(CLOCK_START, CLOCK_END),
    });

    return day === today
      ? t({
          description:
            "When an email leaves, inside a sentence such as “It leaves today at 9:00 AM”. {time} is a time.",
          message: "today at {time}",
          values: { time },
        })
      : t({
          description:
            "[date-and-time] When an email leaves, inside a sentence such as “It leaves Monday at 9:00 AM”. {day} is a weekday or a date and {time} a time. Any word your language needs before a day goes here: “am Montag um 9:00”, “el lunes a las 9:00”.",
          message: "{day} at {time}",
          values: {
            day: isNear ? formatWeekday(leavesAt) : formatDate(day, "sentence", { weekday: true }),
            time,
          },
        });
  };
}
