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

/** The same stretch one step back: the month before, the week before, or that weekday a week ago. */
function getPeriodBefore({ from, to }: Period, when: NonNullable<SchoolQuery["when"]>): Period {
  if (when === "thisMonth" || when === "lastMonth") {
    const end = addIsoDays({ day: from, days: -1 });
    return { from: `${end.slice(0, MONTH)}-01`, to: end };
  }

  // This week isn't over, and the one before it is whole.
  return {
    from: addIsoDays({ day: from, days: -DAYS_PER_WEEK }),
    to:
      when === "thisWeek"
        ? addIsoDays({ day: from, days: -1 })
        : addIsoDays({ day: to, days: -DAYS_PER_WEEK }),
  };
}

/** What a question about a change compares: each month or day with the next, or one stretch with the one before. */
export function getCompared({
  by,
  terms,
  today,
  ...asked
}: Pick<SchoolQuery, "by" | "termKey" | "when"> & { terms: readonly Term[]; today: string }): {
  before: Period | null;
  by: SchoolQuery["by"];
  period: Period | null;
} {
  const { termKey, when } = asked;
  const isPlace = by === "class" || by === "grade";
  const isLong = when === null || when === "year";

  if (when && !isLong && by !== "day" && by !== "month") {
    const period = getPeriod({ termKey, terms, today, when });
    return { before: period && getPeriodBefore(period, when), by, period };
  }

  if (isPlace) {
    const term = terms.find(({ key }) => key === termKey) ?? terms.at(-1);
    const last = term && terms[terms.indexOf(term) - 1];
    const toPeriod = (one: Term) => getPeriod({ termKey: one.key, terms, today, when: null });
    return { before: last ? toPeriod(last) : null, by, period: term ? toPeriod(term) : null };
  }

  // Nobody said since when: a year of months, or a month of days.
  const longest = by === "day" ? "thisMonth" : "year";

  return {
    before: null,
    by: by === "day" ? by : "month",
    period: getPeriod({ termKey, terms, today, when: when ?? (termKey ? null : longest) }),
  };
}
