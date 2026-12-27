import { DEFAULT_PLACE } from "./files/default";
import { type Place } from "./find-place";
import { type SchoolChanges } from "./place-schema";
import { ruleFor } from "./rule-for";

/** Nobody is in a year of it: what someone studies is their classes. */
const GRADE = {
  age: 18,
  key: "university",
  name: {
    de: "Hochschule",
    en: "University",
    es: "Universidad",
    fr: "Université",
    it: "Università",
    ja: "大学",
    ko: "대학교",
    pl: "Uczelnia",
    pt: "Universidade",
    tr: "Üniversite",
  },
  short: "U",
};

const SEMESTER = {
  de: "{n}. Semester",
  en: "Semester {n}",
  es: "Semestre {n}",
  fr: "Semestre {n}",
  it: "Semestre {n}",
  ja: "{n}学期",
  ko: "{n}학기",
  pl: "Semestr {n}",
  pt: "{n}º semestre",
  tr: "{n}. yarıyıl",
};

/** A school's rule taken for everybody here, where no law asks for it. */
const EVERYONE = { for: undefined, source: undefined };

/**
 * How a university or a college starts: its country's calendar, marks and codes, two semesters, attendance in each
 * lesson, and no grades, no official curriculum and none of the rules for children. Its subjects are its own to name.
 */
export function startUniversity({
  attendance,
  dayLength = [],
  scales,
  stages,
}: Place): SchoolChanges {
  // What the country's oldest students have is what people there mean by a mark.
  const oldest = stages.at(-1)?.grades.at(-1)?.key ?? "";
  const scale = ruleFor({ grade: oldest, rules: scales, stages });
  const day = ruleFor({ grade: oldest, rules: dayLength, stages });

  return {
    attendance: { ...attendance, minimums: [], taken: [{ every: "lesson" }] },
    curricula: [],
    dayLength: day ? [{ ...day, ...EVERYONE }] : DEFAULT_PLACE.dayLength,
    minimums: [],
    passing: [{ by: "subject", kind: "marks" }],
    scales:
      scale?.kind === "number" && scale.pass !== undefined
        ? [{ ...scale, ...EVERYONE }]
        : DEFAULT_PLACE.scales,
    stages: [{ grades: [GRADE], key: "higher-education", name: GRADE.name }],
    subjects: [],
    terms: [{ count: 2, key: "semester", name: SEMESTER }],
  };
}
