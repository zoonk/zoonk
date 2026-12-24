import { addIsoDays, daysBetweenIsoDays } from "@zoonk/utils/calendar-day";
import { findDates, getWeekday } from "./date-rules";
import { type Place, findPlace } from "./find-place";
import { type BrokenRule, findAgeIssues, findBrokenRules, findCodeIssues } from "./lawful-changes";
import { type PlaceFile } from "./place-file-schema";
import { type Localized, type SchoolChanges } from "./place-schema";
import { trimRules } from "./trim-rules";
import { type YearRules, yearRulesSchema } from "./year-schema";

type Dates = { ends: string; starts: string };

export type OpenedYear =
  | { broken: BrokenRule[]; issues: string[]; ok: false }
  | { ok: true; rules: YearRules };

function listDays({ ends, starts }: Dates): string[] {
  return Array.from({ length: daysBetweenIsoDays({ from: starts, to: ends }) + 1 }, (_, index) =>
    addIsoDays({ day: starts, days: index }),
  );
}

function getYearDates({
  dates,
  place,
  year,
}: {
  dates?: Dates;
  place: Place;
  year: number;
}): Dates {
  if (dates) {
    return dates;
  }

  const [starts = `${year}-01-01`] = findDates({ rule: place.year.starts, year });
  const [sameYear = ""] = findDates({ rule: place.year.ends, year });
  const [nextYear = `${year + 1}-01-01`] = findDates({ rule: place.year.ends, year: year + 1 });

  return { ends: sameYear > starts ? sameYear : nextYear, starts };
}

function listHolidays({ ends, place, starts }: Dates & { place: Place }) {
  const years = [...new Set([starts, ends].map((date) => Number(date.slice(0, "YYYY".length))))];

  const found = place.holidays
    .filter(({ classes }) => !classes)
    .map((holiday) => ({
      dates: years.flatMap((year) => findDates({ rule: holiday.on, year })),
      holiday,
    }));

  return {
    holidays: found
      .flatMap(({ dates, holiday }) =>
        dates.map((date) => ({ date, key: holiday.key, name: holiday.name })),
      )
      .filter(({ date }) => date >= starts && date <= ends)
      .toSorted((a, b) => a.date.localeCompare(b.date)),
    undatedHolidays: found
      .filter(({ dates }) => dates.length === 0)
      .map(({ holiday }) => holiday.key),
  };
}

/** Terms of about the same number of class days, one starting as the last one ends. */
function splitTerms({
  count,
  ends,
  holidays,
  starts,
  week,
}: Dates & { count: number; holidays: { date: string }[]; week: number[] }): Dates[] {
  const off = new Set(holidays.map(({ date }) => date));

  const classDays = listDays({ ends, starts }).filter(
    (day) => week.includes(getWeekday(day)) && !off.has(day),
  );

  const firstDays = Array.from({ length: count }, (_, index) =>
    index === 0 ? starts : (classDays[Math.round((index * classDays.length) / count)] ?? ends),
  );

  return firstDays.map((day, index) => {
    const next = firstDays[index + 1];
    return { ends: next ? addIsoDays({ day: next, days: -1 }) : ends, starts: day };
  });
}

type TermChoice = Place["terms"][number];

/** "Autumn term" where a place names each, "Term 1" where it counts them. */
function nameTerm({ name, names }: TermChoice, index: number): Localized {
  return {
    ...Object.fromEntries(
      Object.entries(name).map(([language, text]) => [
        language,
        text.replace("{n}", String(index + 1)),
      ]),
    ),
    ...names?.[index],
  };
}

function nameTerms({ choice, dates }: { choice: TermChoice; dates: Dates[] }): YearRules["terms"] {
  return dates.map((term, index) => ({
    ...term,
    key: String(index + 1),
    name: nameTerm(choice, index),
    weight: choice.weights?.[index] ?? 1,
  }));
}

/** An open year's terms by another of the place's ways to split it. */
export function openTerms({
  choice,
  rules: { ends, holidays, starts, week },
}: {
  choice: TermChoice;
  rules: Pick<YearRules, "ends" | "holidays" | "starts" | "week">;
}): YearRules["terms"] {
  return nameTerms({
    choice,
    dates: splitTerms({ count: choice.count, ends, holidays, starts, week }),
  });
}

/** Which of the place's ways to split a year this one uses. */
export function matchTermChoice({
  place,
  rules: { languages, terms },
}: {
  place: Pick<Place, "terms">;
  rules: Pick<YearRules, "languages" | "terms">;
}): TermChoice | null {
  const [first] = terms;

  return (
    place.terms.find(
      (choice) =>
        choice.count === terms.length &&
        languages.some((language) => first?.name[language] === nameTerm(choice, 0)[language]),
    ) ?? null
  );
}

/**
 * A year's own copy of the rules, from the place and the school's changes, for the year that starts
 * in `year`. It never holds AI, privacy or help lines: those are read from today's place.
 */
export function openYear({
  changes,
  code,
  dates,
  files,
  termDates,
  year,
}: {
  changes?: SchoolChanges;
  code: string;
  dates?: Dates;
  files?: readonly PlaceFile[];
  termDates?: Dates[];
  year: number;
}): OpenedYear {
  const place = findPlace({ changes, code, files });
  const chosen = trimRules(place, place.stages);
  const official = findPlace({ code, files });

  const broken = findBrokenRules({ chosen, official });

  const unlawful = [
    ...findAgeIssues({ chosen, official }),
    ...findCodeIssues({ chosen, official }),
  ];

  const yearDates = getYearDates({ dates, place: chosen, year });
  const holidays = listHolidays({ ...yearDates, place: chosen });
  const [choice] = chosen.terms;

  const parsed = yearRulesSchema.safeParse({
    ...yearDates,
    ...holidays,
    areas: chosen.areas ?? [],
    attendance: chosen.attendance,
    curricula: chosen.curricula,
    cycle: chosen.cycle,
    dayLength: chosen.dayLength,
    days: [],
    languages: chosen.languages,
    minimums: chosen.minimums,
    passing: chosen.passing,
    place: code,
    reportCard: chosen.reportCard,
    scales: chosen.scales,
    stages: chosen.stages,
    subjects: chosen.subjects,
    terms:
      choice && termDates
        ? nameTerms({ choice, dates: termDates })
        : choice && openTerms({ choice, rules: { ...yearDates, ...holidays, week: chosen.week } }),
    week: chosen.week,
    words: choice?.words ?? {},
  });

  if (!parsed.success || broken.length > 0 || unlawful.length > 0) {
    const invalid = parsed.error?.issues.map(({ message }) => message) ?? [];
    return { broken, issues: [...unlawful, ...invalid], ok: false };
  }

  return { ok: true, rules: parsed.data };
}
