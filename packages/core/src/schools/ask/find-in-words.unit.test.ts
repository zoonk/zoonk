import { describe, expect, it } from "vitest";
import { filterClasses, findNamedClasses } from "./find-classes";
import { findDay } from "./find-day";
import { findTasks } from "./find-tasks";
import { readTyped } from "./read-typed";

const toClasses = (...names: string[]) => names.map((name) => ({ name }));

function readName(text: string, ...classes: string[]) {
  const { words } = readTyped(text);
  const found = findNamedClasses({ classes: toClasses(...classes), words });

  return { classes: found.classes.map((one) => one.name), said: found.used.map((at) => words[at]) };
}

function filter(text: string) {
  const classes = toClasses("6A", "6B", "16A");
  return filterClasses({ classes, typed: readTyped(text) }).map((one) => one.name);
}

describe("a class in a sentence", () => {
  it.each([
    ["print report cards for 6a", ["6A", "6B"], "6A"],
    ["attendance of 6 A", ["6A", "16A"], "6A"],
    ["notas do 6º A", ["6º A", "6º B"], "6º A"],
    ["notas do 6A", ["6º Ano A", "6º Ano B"], "6º Ano A"],
    ["notas do 6º ano A", ["6º Ano A", "6º Ano B"], "6º Ano A"],
    [
      "chamada do infantil 5b",
      ["Educação Infantil 5 A Tarde", "Educação Infantil 5 B Tarde"],
      "Educação Infantil 5 B Tarde",
    ],
    ["write to the sunflowers families", ["Sunflowers", "Daisies"], "Sunflowers"],
    ["grades of 6A", ["6A", "6A Afternoon"], "6A"],
    ["grades of 6A afternoon", ["6A", "6A Afternoon"], "6A Afternoon"],
  ])("%s", (text, classes, expected) => {
    expect(readName(text, ...classes).classes).toStrictEqual([expected]);
  });

  it("offers each when the sentence says only what they share", () => {
    expect(readName("grades of 6A", "6A Morning", "6A Afternoon").classes).toHaveLength(2);
  });

  it.each(["print a report card", "6 new students", "how do I add a class"])(
    "finds none in %s",
    (text) => {
      expect(readName(text, "6A", "7B")).toStrictEqual({ classes: [], said: [] });
    },
  );

  it("filters as somebody types", () => {
    expect(filter("6")).toStrictEqual(["6A", "6B"]);
    expect(filter("6b")).toStrictEqual(["6B"]);
  });
});

describe("a day in a sentence", () => {
  /** A Thursday. */
  const today = "2026-12-24";

  const find = (text: string, locale = "en") =>
    findDay({ locale, today, words: readTyped(text).words })?.day;

  it.each([
    ["en", "attendance yesterday", "2026-12-23"],
    ["en", "attendance of 6A on Monday", "2026-12-21"],
    ["en", "attendance on December 5th", "2026-12-05"],
    ["en", "attendance on thursday", today],
    ["pt", "chamada de ontem", "2026-12-23"],
    ["pt", "chamada de segunda", "2026-12-21"],
    ["pt", "chamada do dia 5 de março", "2026-03-05"],
    ["ja", "昨日の出席", "2026-12-23"],
    ["ko", "화요일에 결석한 학생", "2026-12-22"],
  ])("%s: %s", (locale, text, day) => {
    expect(find(text, locale)).toBe(day);
  });

  it("takes last year's when this year's hasn't come", () => {
    expect(find("attendance of December 30")).toBe("2025-12-30");
  });

  it("finds none where there is none", () => {
    expect(find("attendance in December")).toBeUndefined();

    expect(
      findDay({ locale: "en", today, without: [1], words: ["attendance", "6a", "december"] }),
    ).toBeNull();
  });
});

describe("what somebody wants to do", () => {
  const TASKS = [
    { label: "Report cards", words: "print report cards, report card, term report, final grades" },
    { label: "Grades", words: "grades, grade book, enter grades, change a grade, average" },
    {
      label: "How students log in",
      words:
        "lost card, new card, print cards, forgot pictures, class code, password, can't log in",
    },
    { label: "Attendance", words: "attendance, roll call, absent, late, who came" },
    {
      label: "New message",
      words: "message families, write to parents, tell parents, announcement",
    },
    { label: "People", words: "new student, enroll, move class, left school, phone number" },
    { label: "Who did what", words: "history, log, who changed a grade, who saw" },
  ];

  const find = (text: string, without: number[] = []) =>
    findTasks({ tasks: TASKS, typed: readTyped(text), without }).map(({ task }) => task.label);

  it.each([
    ["how do I print report cards?", "Report cards"],
    ["a student lost her card", "How students log in"],
    ["a kid can't log in", "How students log in"],
    ["who was absent", "Attendance"],
    ["I need to tell the parents something", "New message"],
    ["a student moved to another class", "People"],
    ["who changed this grade?", "Who did what"],
    ["att", "Attendance"],
    ["how stud", "How students log in"],
  ])("%s", (text, label) => {
    expect(find(text)[0]).toBe(label);
  });

  it("finds a whole Korean word in two syllables, with what's joined to it", () => {
    const tasks = [
      { label: "숙제", words: "숙제, 과제, 제출" },
      { label: "상담 요청", words: "왕따, 괴롭힘, 무서워, 슬퍼" },
      { label: "출석", words: "출석, 결석, 지각" },
    ];

    const findIn = (text: string) =>
      findTasks({ tasks, typed: readTyped(text) }).map(({ task }) => task.label);

    expect(findIn("숙제를 내고 싶어요")).toStrictEqual(["숙제"]);
    expect(findIn("왕따 당했어요")).toStrictEqual(["상담 요청"]);
  });

  it("finds nothing in what nobody can do here", () => {
    expect(find("the projector is broken")).toStrictEqual([]);
  });

  it("doesn't read a finished word as the start of a longer one", () => {
    expect(find("do re mi")).toStrictEqual([]);
  });
});
