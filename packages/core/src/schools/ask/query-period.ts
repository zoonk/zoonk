import { addIsoDays } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { type SchoolQuery } from "./school-query";

type Term = { ends: string; key: string; starts: string };
export type Period = { from: string; to: string };

const MONTH = "YYYY-MM".length;

/** Monday's, as a timetable's week begins. */
function getWeekStart(day: string): string {
  const weekday = (new Date(`${day}T00:00:00Z`).getUTCDay() + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK;
  return addIsoDays({ day, days: -weekday });
}

/** The days a question is about, and none that hasn't come. Null when it never said. */
export function getPeriod({
  terms,
  termKey,
  today,
  when,
}: Pick<SchoolQuery, "termKey" | "when"> & {
  terms: readonly Term[];
  today: string;
}): Period | null {
  const week = getWeekStart(today);
  const month = `${today.slice(0, MONTH)}-01`;
  const lastMonthsEnd = addIsoDays({ day: month, days: -1 });
  const yesterday = addIsoDays({ day: today, days: -1 });

  const periods: Record<NonNullable<SchoolQuery["when"]>, Period> = {
    lastMonth: { from: `${lastMonthsEnd.slice(0, MONTH)}-01`, to: lastMonthsEnd },
    lastWeek: {
      from: addIsoDays({ day: week, days: -DAYS_PER_WEEK }),
      to: addIsoDays({ day: week, days: -1 }),
    },
    thisMonth: { from: month, to: today },
    thisWeek: { from: week, to: today },
    today: { from: today, to: today },
    year: { from: terms[0]?.starts ?? today, to: today },
    yesterday: { from: yesterday, to: yesterday },
  };

  if (when) {
    return periods[when];
  }

  const term = terms.find(({ key }) => key === termKey);
  return term ? { from: term.starts, to: term.ends < today ? term.ends : today } : null;
}
