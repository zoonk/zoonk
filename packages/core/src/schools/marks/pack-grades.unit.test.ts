import { describe, expect, it } from "vitest";
import { type Cell } from "./cell";
import { packGrades, unpackGrades } from "./pack-grades";
import { type SeenGrades } from "./see-grades";

const NOTHING: Cell = { from: null, isAsked: false, isTyped: false, state: "notYet", value: null };

const column = (id: string) => ({
  assignmentId: null,
  id,
  isRecovery: false,
  kind: "byHand" as const,
  termKey: "1",
  title: id,
  weight: 1,
});

const term = (key: string) => ({
  closedOn: null,
  hasClosed: false,
  isEnding: false,
  key,
  name: { en: key },
  openTests: [],
  shown: null,
  weight: 1,
});

const usualTerm = {
  fromBefore: [],
  gradeKey: "6",
  hasComment: false,
  isClosed: false,
  isOurs: true,
  missing: 0,
  value: null,
  where: "here" as const,
};

const student = (enrollmentId: string) => ({
  enrollmentId,
  gradeKey: "6",
  hasLeft: false,
  name: { full: enrollmentId, initials: "A", kept: enrollmentId, short: enrollmentId },
  number: null,
  personId: enrollmentId,
  year: null,
});

describe("a class's marks on their way to the page", () => {
  it("brings every kind of mark to the page as the school has it", () => {
    const grades: SeenGrades = {
      classId: "class",
      className: "6A",
      classSubjectId: "subject",
      columns: ["quiz", "essay", "test", "level", "project"].map((id) => column(id)),
      couldCount: [],
      habitScales: {},
      hasComments: false,
      hasHomework: false,
      hasRecovery: false,
      languages: ["en"],
      may: { changeClosed: false, changeMarks: true, giveWork: true },
      needsAttendance: false,
      nextSharing: {
        familySeesAt: "2027-01-21T03:00:00.000Z",
        studentSeesAt: "2027-01-21T01:00:00.000Z",
      },
      papers: "print",
      scales: {},
      sharesWithFamilies: true,
      shownTerm: "1",
      skillGrades: [],
      students: [
        {
          ...student("ava"),
          cells: {
            essay: { ...NOTHING, isTyped: true, state: "excused" },
            level: { ...NOTHING, isTyped: true, state: "given", value: "B" },
            quiz: { ...NOTHING, isTyped: true, state: "given", value: 0 },
            test: { ...NOTHING, from: { outOf: 10, points: 8 }, state: "given", value: 80 },
          },
          terms: {
            "1": { ...usualTerm, hasComment: true, missing: 1, value: 0 },
            "2": {
              ...usualTerm,
              fromBefore: [
                { cell: NOTHING, id: "old", kind: "byHand", title: "Before", weight: 2 },
              ],
              gradeKey: "5",
              isClosed: true,
              isOurs: false,
              value: 71.5,
              where: "elsewhere",
            },
          },
        },
        {
          ...student("ben"),
          cells: {
            essay: { ...NOTHING, isAsked: true, state: "missing" },
            level: { ...NOTHING, state: "notOwed" },
            project: NOTHING,
            quiz: { ...NOTHING, state: "toCheck" },
          },
          terms: { "1": usualTerm, "2": usualTerm },
        },
      ],
      subjectKey: "math",
      subjectName: { en: "Math" },
      terms: [term("1"), term("2")],
      timeZone: "UTC",
      waitingTerm: null,
    };

    expect(unpackGrades(packGrades(grades))).toStrictEqual(grades);
  });
});
