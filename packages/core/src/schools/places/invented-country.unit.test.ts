import { describe, expect, it } from "vitest";
import { VELDORA } from "../seed/invented-country";
import { type AttendanceCount, countAttendance, getAttendanceStanding } from "./attendance";
import { buildCalendar, countYear } from "./calendar";
import { findCurriculum } from "./curricula-for";
import { PLACE_FILES } from "./files";
import { findPlace } from "./find-place";
import { openYear } from "./open-year";
import { countTerms, getWords } from "./place-words";
import { readName } from "./read-name";
import { ruleFor } from "./rule-for";
import { isMarked, markFromPoints, showMark } from "./scale-values";
import { ELSEWHERE, MISSED } from "./subject-mark";
import { addUpMarks } from "./term-result";
import { type SubjectYear } from "./year-outcome";
import { getYearResult } from "./year-result";
import { type YearRules } from "./year-schema";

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

    const [, scale = null] = rules.scales;

    const onScaleOf = (grade: string) =>
      ruleFor({ grade, rules: rules.scales, stages: rules.stages });

    const term = addUpMarks({
      marks: [
        { value: 1, weight: 1 },
        { value: 2.5, weight: 3 },
        { value: null, weight: 1 },
        { excused: true, value: null, weight: 1 },
      ],
      scale: onScaleOf("4"),
    });

    expect(term).toStrictEqual({ missing: 1, value: 2 });
    expect(isMarked(scale) && markFromPoints({ outOf: 20, points: 15, scale })).toBe(2);

    expect(addUpMarks({ marks: [], scale: onScaleOf("1") })).toStrictEqual({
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
