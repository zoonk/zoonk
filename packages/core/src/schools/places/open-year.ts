import { addIsoDays, daysBetweenIsoDays } from "@zoonk/utils/calendar-day";
import { findDates, getWeekday } from "./date-rules";
import { type Place, findPlace } from "./find-place";
import { type PlaceFile, type SchoolChanges, type Source } from "./place-schema";
import { matchGrade, ruleFor, rulesFor } from "./rule-for";
import { type YearRules, yearRulesSchema } from "./year-schema";

type Dates = { ends: string; starts: string };

/** A rule of the place the school's own changes would go below. */
type BrokenRule = {
  asked: number | null;
  grade: string;
  least: number;
  rule: "attendance" | "days" | "hours" | "minutes" | "sessions";
  source: Source;
};

type OpenedYear =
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

function buildTerms({
  dates,
  place,
  termDates,
}: {
  dates: Dates & { holidays: { date: string }[] };
  place: Place;
  termDates?: Dates[];
}): YearRules["terms"] {
  const [choice] = place.terms;

  if (!choice) {
    return [];
  }

  const terms = termDates ?? splitTerms({ ...dates, count: choice.count, week: place.week });

  return terms.map((term, index) => ({
    ...term,
    key: String(index + 1),
    name: Object.fromEntries(
      Object.entries(choice.name).map(([language, name]) => [
        language,
        name.replace("{n}", String(index + 1)),
      ]),
    ),
    weight: choice.weights?.[index] ?? 1,
  }));
}

/** Every grade of the school beside the place's own, which holds the law for it. */
function pairGrades({ chosen, official }: { chosen: Place; official: Place }) {
  return chosen.stages
    .flatMap((stage) => stage.grades)
    .map((grade) => ({
      grade: grade.key,
      lawGrade: matchGrade({ grade, stages: official.stages })?.key ?? grade.key,
    }));
}

function findBrokenAttendance({ chosen, official }: { chosen: Place; official: Place }) {
  return pairGrades({ chosen, official }).flatMap(({ grade, lawGrade }): BrokenRule[] => {
    const asked = ruleFor({ grade, rules: chosen.attendance.minimums, stages: chosen.stages });

    const law = ruleFor({
      grade: lawGrade,
      rules: official.attendance.minimums,
      stages: official.stages,
    });

    return law?.source && law.share > (asked?.share ?? 0)
      ? [
          {
            asked: asked?.share ?? null,
            grade,
            least: law.share,
            rule: "attendance",
            source: law.source,
          },
        ]
      : [];
  });
}

function findBrokenMinimums({ chosen, official }: { chosen: Place; official: Place }) {
  return pairGrades({ chosen, official }).flatMap(({ grade, lawGrade }) => {
    const own = rulesFor({ grade, rules: chosen.minimums, stages: chosen.stages });
    const laws = rulesFor({ grade: lawGrade, rules: official.minimums, stages: official.stages });

    return laws.flatMap((law): BrokenRule[] => {
      const asked = own.find(({ unit }) => unit === law.unit)?.amount ?? null;

      return law.source && law.amount > (asked ?? 0)
        ? [{ asked, grade, least: law.amount, rule: law.unit, source: law.source }]
        : [];
    });
  });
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
  const chosen = findPlace({ changes, code, files });
  const official = findPlace({ code, files });

  const broken = [
    ...findBrokenAttendance({ chosen, official }),
    ...findBrokenMinimums({ chosen, official }),
  ];

  const yearDates = getYearDates({ dates, place: chosen, year });
  const holidays = listHolidays({ ...yearDates, place: chosen });

  const parsed = yearRulesSchema.safeParse({
    ...yearDates,
    ...holidays,
    areas: chosen.areas ?? [],
    attendance: chosen.attendance,
    curricula: chosen.curricula,
    days: [],
    languages: chosen.languages,
    minimums: chosen.minimums,
    passing: chosen.passing,
    place: code,
    reportCard: chosen.reportCard,
    scales: chosen.scales,
    stages: chosen.stages,
    subjects: chosen.subjects,
    terms: buildTerms({ dates: { ...yearDates, ...holidays }, place: chosen, termDates }),
    week: chosen.week,
    words: chosen.terms[0]?.words ?? {},
  });

  if (!parsed.success || broken.length > 0) {
    return { broken, issues: parsed.error?.issues.map(({ message }) => message) ?? [], ok: false };
  }

  return { ok: true, rules: parsed.data };
}
