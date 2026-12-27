import { type PlaceFile } from "../place-file-schema";
import { type Source } from "../source-schema";
import { numberedGrades } from "./numbered-grades";

const READ_ON = "2026-12-24";

function attendance(at: string): Source {
  return {
    at: `Working together to improve school attendance, ${at}`,
    readOn: READ_ON,
    url: "https://www.gov.uk/government/publications/working-together-to-improve-school-attendance",
  };
}

const BANK_HOLIDAYS: Source = { readOn: READ_ON, url: "https://www.gov.uk/bank-holidays" };

const PRIMARY = ["primary"];
const FIRST_SECONDARY = ["7", "8", "9"];
const EXAM_YEARS = ["10", "11"];

const YEAR_NAME = { en: "Year {n}" };

type Code = NonNullable<PlaceFile["attendance"]>["codes"][number];

function away(code: string, label: string, paragraph: number): Code {
  return {
    key: code,
    label: { en: label },
    meaning: "excused",
    short: code,
    source: attendance(`paragraph ${paragraph}`),
  };
}

function unexplained(code: string, label: string, paragraph: number): Code {
  return { ...away(code, label, paragraph), meaning: "unexcused" };
}

/** Learning somewhere else that day, which counts as being there. */
function elsewhere(code: string, label: string, paragraph: number): Code {
  return { ...away(code, label, paragraph), meaning: "present" };
}

/** Not a possible attendance, so it's in neither side of the count. */
function notPossible(code: string, label: string, paragraph: number): Code {
  return { ...away(code, label, paragraph), meaning: "not-expected" };
}

/**
 * England's schools. Scotland, Wales and Northern Ireland have rules of their own. `privacy` is empty: nobody
 * has read the law's own words on a child's consent, so a school here keeps no student records yet.
 */
export const ENGLAND: PlaceFile = {
  attendance: {
    // Four official codes have no line, since no one marks them: / and \ are being here, Z is before a
    // student's first day and # is a day the calendar has no classes on.
    codes: [
      unexplained("N", "No reason yet", 409),
      away("I", "Ill", 376),
      { ...unexplained("L", "Late", 300), meaning: "late" },
      unexplained("U", "Late, after the register closed", 414),
      away("M", "Medical or dental appointment", 330),
      unexplained("O", "Away, no good reason", 411),
      unexplained("G", "Holiday the school didn’t agree to", 406),
      away("C", "Exceptional leave", 358),
      away("C1", "Performing or working, with a licence", 325),
      away("C2", "Agreed part-time timetable", 349),
      away("E", "Suspended or excluded", 379),
      away("J1", "Interview for a job or a place", 334),
      away("R", "Religious day", 372),
      away("S", "Study leave", 338),
      away("T", "Family travelling for work", 365),
      elsewhere("V", "School trip", 307),
      elsewhere("P", "Sport", 312),
      elsewhere("W", "Work experience", 316),
      elsewhere("K", "Taught where the council arranged", 304),
      elsewhere("B", "Learning somewhere else", 321),
      notPossible("D", "At their other school", 352),
      notPossible("X", "Not asked to come", 342),
      notPossible("Q", "No transport arranged by the council", 381),
      notPossible("Y1", "School transport didn’t run", 384),
      notPossible("Y2", "Travel disrupted everywhere", 386),
      notPossible("Y3", "Part of the school closed", 388),
      notPossible("Y4", "Whole school closed", 391),
      notPossible("Y5", "In detention by a court or the police", 395),
      notPossible("Y6", "Public health rules", 399),
      notPossible("Y7", "Something else nobody could avoid", 403),
    ],
    minimums: [{ decides: false, over: "year", share: 0.9, source: attendance("paragraph 134") }],
    taken: [{ every: "session", sessionsADay: 2 }],
    warnAt: { share: 0.5 },
  },
  code: "GB-ENG",
  // The expected week of 32.5 hours, over five days.
  dayLength: [{ minutes: 390 }],
  diary: { here: ["/", "\\"], signs: ["teacher"], source: attendance("Code / \\") },
  earlyWriting: { subjects: ["english"] },
  holidays: [
    {
      key: "new-year",
      name: { en: "New Year’s Day" },
      on: { day: 1, month: 1 },
      source: BANK_HOLIDAYS,
    },
    {
      key: "good-friday",
      name: { en: "Good Friday" },
      on: { daysAfterEaster: -2 },
      source: BANK_HOLIDAYS,
    },
    {
      key: "easter-monday",
      name: { en: "Easter Monday" },
      on: { daysAfterEaster: 1 },
      source: BANK_HOLIDAYS,
    },
    {
      key: "early-may",
      name: { en: "Early May bank holiday" },
      on: { month: 5, nth: 1, weekday: 1 },
      source: BANK_HOLIDAYS,
    },
    {
      key: "spring",
      name: { en: "Spring bank holiday" },
      on: { month: 5, nth: -1, weekday: 1 },
      source: BANK_HOLIDAYS,
    },
    {
      key: "summer",
      name: { en: "Summer bank holiday" },
      on: { month: 8, nth: -1, weekday: 1 },
      source: BANK_HOLIDAYS,
    },
    {
      key: "christmas",
      name: { en: "Christmas Day" },
      on: { day: 25, month: 12 },
      source: BANK_HOLIDAYS,
    },
    {
      key: "boxing-day",
      name: { en: "Boxing Day" },
      on: { day: 26, month: 12 },
      source: BANK_HOLIDAYS,
    },
  ],
  languages: ["en"],
  minimums: [
    {
      amount: 380,
      source: {
        at: "Length of the school week, on the Education (School Day and School Year) (England) Regulations 1999",
        readOn: READ_ON,
        url: "https://www.gov.uk/government/publications/length-of-the-school-week-minimum-expectation",
      },
      unit: "sessions",
    },
  ],
  parent: "default",
  passing: [{ kind: "always" }],
  reportCard: {
    every: "year",
    shows: ["comment", "attendance", "absences", "meeting"],
    source: {
      at: "Information that must be reported in annual reports",
      readOn: READ_ON,
      url: "https://www.gov.uk/guidance/school-reports-on-pupil-performance-guide-for-headteachers",
    },
  },
  rollOrder: "last-name",
  scales: [
    { for: ["R"], key: "words", kind: "comment" },
    { better: "higher", for: EXAM_YEARS, key: "9-1", kind: "number", max: 9, min: 1, step: 1 },
    {
      for: ["sixth-form"],
      key: "a-levels",
      kind: "levels",
      levels: ["U", "E", "D", "C", "B", "A", "A*"].map((grade, value) => ({
        key: grade,
        label: { en: grade },
        value,
      })),
    },
    {
      key: "expected",
      kind: "levels",
      levels: [
        { key: "towards", label: { en: "Working towards what’s expected" }, value: 0 },
        { key: "expected", label: { en: "As expected" }, value: 1 },
        { key: "greater", label: { en: "Above what’s expected" }, value: 2 },
      ],
    },
  ],
  stages: [
    {
      grades: [
        { age: 4, key: "R", name: { en: "Reception" }, short: "R" },
        ...numberedGrades({ count: 6, firstAge: 5, name: YEAR_NAME }),
      ],
      key: "primary",
      name: { en: "Primary" },
    },
    {
      grades: numberedGrades({ count: 5, firstAge: 11, firstNumber: 7, name: YEAR_NAME }),
      key: "secondary",
      name: { en: "Secondary" },
    },
    {
      grades: numberedGrades({ count: 2, firstAge: 16, firstNumber: 12, name: YEAR_NAME }),
      key: "sixth-form",
      name: { en: "Sixth form" },
    },
  ],
  subjects: [
    { key: "english", name: { en: "English" } },
    { key: "math", name: { en: "Mathematics" } },
    { key: "science", name: { en: "Science" } },
    { for: [...PRIMARY, ...FIRST_SECONDARY], key: "design", name: { en: "Design and technology" } },
    { key: "computing", name: { en: "Computing" } },
    { key: "geography", name: { en: "Geography" } },
    { key: "history", name: { en: "History" } },
    { key: "art", name: { en: "Art and design" } },
    { key: "music", name: { en: "Music" } },
    { key: "physical-education", name: { en: "Physical education" } },
    { key: "languages", name: { en: "Languages" } },
    { for: ["secondary"], key: "citizenship", name: { en: "Citizenship" } },
    { key: "religion", name: { en: "Religious education" } },
  ],
  terms: [
    {
      count: 3,
      key: "term",
      name: { en: "Term {n}" },
      names: [{ en: "Autumn term" }, { en: "Spring term" }, { en: "Summer term" }],
    },
    { count: 6, key: "half-term", name: { en: "Half term {n}" } },
  ],
  timeZone: "Europe/London",
  words: {
    en: {
      absences: "Sessions missed",
      grade: "Year",
      guardian: "Parent or carer",
      principal: "Headteacher",
      reportCard: "Annual report",
    },
  },
  year: { ends: { day: 20, month: 7 }, starts: { day: 1, month: 9 } },
};
