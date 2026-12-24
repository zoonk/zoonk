import { describe, expect, it } from "vitest";
import { type AttendanceCount, countAttendance, getAttendanceStanding } from "./attendance";
import { buildCalendar, countYear } from "./calendar";
import { findCurriculum } from "./curricula-for";
import { PLACE_FILES } from "./files";
import { numberedGrades } from "./files/numbered-grades";
import { findPlace } from "./find-place";
import { openYear } from "./open-year";
import { type PlaceFile } from "./place-schema";
import { countTerms, getWords } from "./place-words";
import { readName } from "./read-name";
import { isMarked, markFromPoints, showMark } from "./scale-values";
import { ELSEWHERE, MISSED } from "./subject-mark";
import { getTermResult } from "./term-result";
import { type SubjectYear } from "./year-outcome";
import { getYearResult } from "./year-result";
import { type YearRules } from "./year-schema";

const LAW = { at: "Schools Act, 9", readOn: "2026-12-23", url: "https://example.com/schools-act" };

/** Everything unusual at once: if this needs a change in code, the place's shape is wrong. */
const VELDORA: PlaceFile = {
  ai: [{ for: ["1", "2", "3"], most: "off", source: LAW }],
  areas: [
    { key: "nature", name: { en: "Nature" } },
    { key: "people", name: { en: "People" } },
  ],
  attendance: {
    codes: [
      { key: "gone", label: { en: "Gone" }, meaning: "unexcused", short: "0" },
      { key: "told", label: { en: "Gone, we were told" }, meaning: "excused", short: "1" },
      { key: "harvest", label: { en: "Harvest" }, leftOut: true, meaning: "excused", short: "2" },
      { key: "slow", label: { en: "Slow ferry" }, meaning: "late", short: "3" },
      { key: "home", label: { en: "Home day" }, meaning: "not-expected", short: "4" },
    ],
    minimums: [{ over: "year", planFrom: 0.7, share: 0.8, source: LAW }],
    taken: [{ every: "session", sessionsADay: 2 }],
    warnAt: { share: 0.5 },
  },
  code: "ZZ",
  holidays: [
    { key: "tide", name: { en: "High Tide" }, on: { month: 9, nth: -1, weekday: 2 }, source: LAW },
    { key: "moon", name: { en: "New Moon" }, on: { dates: ["2027-11-08"] }, source: LAW },
  ],
  languages: ["en"],
  minimums: [{ amount: 380, source: LAW, unit: "sessions" }],
  parent: "default",
  passing: [
    { for: ["1"], kind: "always", source: LAW },
    { by: "area", for: ["upper"], kind: "marks", source: LAW },
    {
      by: "subject",
      carry: 1,
      council: true,
      kind: "marks",
      recovery: { keep: "average", most: 3, source: LAW },
      source: LAW,
    },
  ],
  scales: [
    { for: ["1"], key: "words", kind: "comment" },
    { better: "lower", key: "1-5", kind: "number", max: 5, min: 1, pass: 3, step: 0.5 },
  ],
  stages: [
    {
      grades: numberedGrades({ count: 5, firstAge: 7, name: { en: "Ring {n}" } }),
      key: "lower",
      name: { en: "Lower rings" },
    },
    {
      grades: numberedGrades({ count: 2, firstAge: 12, firstNumber: 6, name: { en: "Ring {n}" } }),
      key: "upper",
      name: { en: "Upper rings" },
    },
  ],
  subjects: [
    { area: "nature", key: "sea", name: { en: "Sea" } },
    { area: "nature", key: "sky", name: { en: "Sky" } },
    { area: "people", key: "trade", name: { en: "Trade" } },
  ],
  terms: [
    {
      count: 5,
      key: "tide",
      name: { en: "Tide {n}" },
      words: {
        en: { closeTerm: "Close the tide", terms: { one: "{count} tide", other: "{count} tides" } },
      },
    },
  ],
  week: [0, 1, 2, 3, 4],
  words: { en: { marks: "Weights", principal: "Harbormaster" } },
  year: { ends: { month: 5, nth: 1, weekday: 4 }, starts: { month: 7, nth: 2, weekday: 0 } },
};

const files = [...PLACE_FILES, VELDORA];

function openVeldora(): YearRules {
  const year = openYear({ code: "ZZ", files, year: 2027 });

  if (!year.ok) {
    throw new Error([...year.issues, ...year.broken.map(({ rule }) => rule)].join("\n"));
  }

  return year.rules;
}

function subject(key: string, marks: SubjectYear["terms"][string][], recovery?: number | string) {
  return {
    key,
    recovery,
    terms: Object.fromEntries(marks.map((mark, index) => [String(index + 1), mark])),
  };
}

const ALWAYS_HERE: AttendanceCount = {
  excused: 0,
  expected: 400,
  late: 3,
  leftOut: 0,
  unexcused: 0,
};

function finish(grade: string, subjects: SubjectYear[], attendance = ALWAYS_HERE) {
  const { because, councilMayDecide, outcome } = getYearResult({
    attendance,
    grade,
    rules: openVeldora(),
    subjects,
  });

  return { councilMayDecide, outcome, rules: because.map(({ key, rule }) => [rule, key]) };
}

const GOOD = [2, 2, 1.5, 2, 2];
const BAD = [4, 4, 4.5, 4, 4];

describe("a country that exists only in this file", () => {
  it("opens a year of five terms from July, and says which holiday has no date yet", () => {
    const rules = openVeldora();

    expect([rules.starts, rules.ends]).toStrictEqual(["2027-07-11", "2028-05-04"]);

    expect(rules.terms.map(({ name }) => name.en)).toStrictEqual([
      "Tide 1",
      "Tide 2",
      "Tide 3",
      "Tide 4",
      "Tide 5",
    ]);

    expect(rules.holidays.map(({ date, key }) => [date, key])).toStrictEqual([
      ["2027-09-28", "tide"],
      ["2027-11-08", "moon"],
    ]);

    const later = openYear({ code: "ZZ", files, year: 2028 });

    expect(later.ok && later.rules.undatedHolidays).toStrictEqual(["moon"]);
  });

  it("counts its own week in sessions, and what a storm costs", () => {
    const rules = openVeldora();
    const off = buildCalendar({ grade: "4", rules }).filter(({ kind }) => kind === "weekend");
    const [calm] = countYear({ grade: "4", minutesADay: 300, rules });
    const lost = buildCalendar({ grade: "4", rules }).filter(({ kind }) => kind === "class");

    const storm = lost
      .slice(0, 30)
      .map(({ date }) => ({ date, for: ["lower"], kind: "no-class" as const, title: "Storm" }));

    const [stormy] = countYear({ grade: "4", minutesADay: 300, rules: { ...rules, days: storm } });

    const [untouched] = countYear({
      grade: "6",
      minutesADay: 300,
      rules: { ...rules, days: storm },
    });

    expect(new Set(off.map(({ date }) => new Date(date).getUTCDay()))).toStrictEqual(
      new Set([5, 6]),
    );

    expect(calm).toMatchObject({ daysToMakeUp: 0, have: 426, need: 380, unit: "sessions" });
    expect(stormy).toMatchObject({ daysToMakeUp: 7, have: 366 });
    expect(untouched?.have).toBe(426);
  });

  it("reads its own attendance codes", () => {
    const rules = openVeldora();

    const count = countAttendance({
      codes: ["gone", "gone", "told", "harvest", "slow", "home"],
      rules,
      taken: 20,
    });

    expect(count).toStrictEqual({ excused: 1, expected: 19, late: 1, leftOut: 1, unexcused: 2 });

    expect(getAttendanceStanding({ count, grade: "4", planned: 20, rules })).toMatchObject({
      canStillMiss: 0,
      status: "close",
    });
  });

  it("turns marks upside down: the lower number wins", () => {
    const rules = openVeldora();

    const term = getTermResult({
      grade: "4",
      marks: [
        { value: 1, weight: 1 },
        { value: 2.5, weight: 3 },
        { value: null, weight: 1 },
        { excused: true, value: null, weight: 1 },
      ],
      rules,
    });

    expect(term).toStrictEqual({ missing: 1, value: 2 });

    const [, scale = null] = rules.scales;

    expect(isMarked(scale) && markFromPoints({ outOf: 20, points: 15, scale })).toBe(2);

    expect(getTermResult({ grade: "1", marks: [], rules })).toStrictEqual({
      missing: 0,
      value: null,
    });
  });

  it.each([
    ["comments only", "1", [], ALWAYS_HERE, "passed", ["always", null]],
    ["good marks", "4", [subject("sea", GOOD)], ALWAYS_HERE, "passed", ["subject", "sea"]],
    [
      "one failed subject taken along",
      "4",
      [subject("sea", BAD, MISSED), subject("sky", GOOD)],
      ALWAYS_HERE,
      "passed",
      ["carry", "sea"],
    ],
    [
      "a recovery that worked",
      "4",
      [subject("sea", BAD, 1)],
      ALWAYS_HERE,
      "passed",
      ["subject", "sea"],
    ],
    [
      "an area carried by its other subject",
      "6",
      [subject("sea", BAD), subject("sky", GOOD)],
      ALWAYS_HERE,
      "passed",
      ["area", "nature"],
    ],
    [
      "arriving in the third term",
      "4",
      [subject("sea", [ELSEWHERE, ELSEWHERE, 2, 2, 2])],
      ALWAYS_HERE,
      "passed",
      ["subject", "sea"],
    ],
    [
      "a recovery still to come",
      "4",
      [subject("sea", BAD)],
      ALWAYS_HERE,
      "recovery",
      ["recovery", "sea"],
    ],
    [
      "a mark still owed",
      "4",
      [subject("sea", [2, 2, 2, 2])],
      ALWAYS_HERE,
      "waiting",
      ["missing", "sea"],
    ],
    ["a failed area", "6", [subject("sea", BAD)], ALWAYS_HERE, "failed", ["area", "nature"]],
    [
      "away enough to need a plan",
      "4",
      [subject("sea", GOOD)],
      { ...ALWAYS_HERE, unexcused: 100 },
      "plan",
      ["attendance", null],
    ],
    [
      "away too much, comments or not",
      "1",
      [],
      { ...ALWAYS_HERE, unexcused: 121 },
      "failed",
      ["attendance", null],
    ],
  ] as const)("%s", (_, grade, subjects, attendance, outcome, rule) => {
    expect(finish(grade, [...subjects], attendance)).toMatchObject({ outcome, rules: [rule] });
  });

  it("fails two bad subjects, and its council may still decide", () => {
    expect(finish("4", [subject("sea", BAD, 5), subject("sky", BAD, MISSED)])).toStrictEqual({
      councilMayDecide: true,
      outcome: "failed",
      rules: [
        ["subject", "sea"],
        ["subject", "sky"],
      ],
    });
  });

  it("speaks its own words and borrows the rest", () => {
    const place = findPlace({ code: "ZZ", files });
    const words = getWords({ language: "en", place });
    const scale = place.scales[1];

    expect([words.marks, words.principal, words.closeTerm, words.guardian]).toStrictEqual([
      "Weights",
      "Harbormaster",
      "Close the tide",
      "Parent or guardian",
    ]);

    expect(countTerms({ count: 5, language: "en", words })).toBe("5 tides");
    expect(getWords({ language: "pl", place }).closeTerm).toBe("Zamknij okres");

    expect(readName({ language: "pl", languages: place.languages, name: { en: "Ring 4" } })).toBe(
      "Ring 4",
    );

    expect(
      scale?.kind === "number" && showMark({ language: "de", scale, value: 2.5 }),
    ).toStrictEqual({ label: null, number: "2,5" });

    expect(findCurriculum({ day: "2027-09-01", grade: "4", place, subject: "sea" })).toBeNull();
  });
});
