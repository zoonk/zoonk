import { addIsoDays, daysBetweenIsoDays } from "@zoonk/utils/calendar-day";
import { getWeekday } from "./date-rules";
import { type Localized } from "./place-schema";
import { ruleFor, rulesFor } from "./rule-for";
import { type Source } from "./source-schema";
import { type SchoolDay, type YearRules } from "./year-schema";

export type CalendarDay = {
  date: string;
  events: string[];
  holiday: Localized | null;
  kind: "class" | "holiday" | "make-up" | "no-class" | "weekend";
  term: string | null;
  title: string | null;
};

type CountedMinimum = {
  daysToMakeUp: number;
  have: number;
  need: number;
  source: Source | null;
  unit: "days" | "hours" | "minutes" | "sessions";
};

const MINUTES_IN_AN_HOUR = 60;

function getKind({
  date,
  holiday,
  own,
  rules,
  term,
}: {
  date: string;
  holiday: boolean;
  own: SchoolDay[];
  rules: YearRules;
  term: boolean;
}): CalendarDay["kind"] {
  if (own.some(({ kind }) => kind === "make-up")) {
    return "make-up";
  }

  if (!rules.week.includes(getWeekday(date))) {
    return "weekend";
  }

  if (holiday) {
    return "holiday";
  }

  return term && !own.some(({ kind }) => kind === "no-class") ? "class" : "no-class";
}

/** Every day of the year for one grade. A make-up day may come after the year's last day. */
export function buildCalendar({
  grade,
  rules,
}: {
  grade: string;
  rules: YearRules;
}): CalendarDay[] {
  const { stages } = rules;
  const own = rulesFor({ grade, rules: rules.days, stages });
  const last = [rules.ends, ...own.map(({ date }) => date)].toSorted().at(-1) ?? rules.ends;
  const length = daysBetweenIsoDays({ from: rules.starts, to: last }) + 1;

  return Array.from({ length }, (_, index) => {
    const date = addIsoDays({ day: rules.starts, days: index });
    const today = own.filter((day) => day.date === date);
    const holiday = rules.holidays.find((day) => day.date === date)?.name ?? null;
    const term = rules.terms.find(({ ends, starts }) => starts <= date && date <= ends);

    const kind = getKind({
      date,
      holiday: holiday !== null,
      own: today,
      rules,
      term: Boolean(term),
    });

    return {
      date,
      events: today.flatMap((day) => (day.kind === "event" && day.title ? [day.title] : [])),
      holiday,
      kind,
      term: term?.key ?? (kind === "make-up" ? (rules.terms.at(-1)?.key ?? null) : null),
      title: today.find((day) => day.kind !== "event")?.title ?? null,
    };
  });
}

/** What the place asks of a year, what this calendar gives, and the days still missing. */
export function countYear({
  grade,
  minutesADay,
  rules,
}: {
  grade: string;
  minutesADay: number;
  rules: YearRules;
}): CountedMinimum[] {
  const { stages } = rules;

  const classDays = buildCalendar({ grade, rules }).filter(
    ({ kind }) => kind === "class" || kind === "make-up",
  ).length;

  const sessionsADay = ruleFor({ grade, rules: rules.attendance.taken, stages })?.sessionsADay ?? 1;
  const inADay = { days: 1, hours: minutesADay, minutes: minutesADay, sessions: sessionsADay };

  return rulesFor({ grade, rules: rules.minimums, stages }).map(({ amount, source, unit }) => {
    const parts = unit === "hours" ? MINUTES_IN_AN_HOUR : 1;
    const given = classDays * inADay[unit];

    return {
      daysToMakeUp: Math.max(0, Math.ceil((amount * parts - given) / inADay[unit])),
      have: given / parts,
      need: amount,
      source: source ?? null,
      unit,
    };
  });
}
