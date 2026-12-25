import { tables } from "@zoonk/db";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type OneSchool } from "../_test-utils/term-marks";
import { askSchool } from "../access/run-school-capability";
import { seeResults } from "./see-results";

const nameStudents = (className: string, count: number) =>
  Array.from({ length: count }, (_, index) => [`Student ${index}`, className] as const);

const SIX_A = nameStudents("6A", 6);
const SIX_B = nameStudents("6B", 5);
/** One fewer than a group can be shown with. */
const SEVEN = nameStudents("7A", 4);
const EIGHT = nameStudents("8A", 4);

const SEVEN_B = nameStudents("7B", 8);

/** In the last of Brazil's four terms, where marks go to 10. */
const NOW = new Date("2026-12-10T18:00:00Z");

describe("a school's results in one picture", () => {
  let school: OneSchool;

  beforeAll(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });

    school = await makeOneSchool({
      classes: [
        { grade: "6", name: "6A", students: SIX_A, subjects: ["math"] },
        { grade: "6", name: "6B", students: SIX_B, subjects: ["math"] },
        { grade: "7", name: "7A", students: SEVEN, subjects: ["math"] },
        { grade: "7", name: "7B", students: SEVEN_B, subjects: ["math"] },
        { grade: "8", name: "8A", students: EIGHT, subjects: ["math"] },
      ],
      place: "BR",
      timeZone: "America/Sao_Paulo",
    });
  });

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    await school.signIn();
  });

  function close({
    className,
    isClosed = true,
    students,
    termKey,
    value,
  }: {
    className: string;
    isClosed?: boolean;
    students: readonly (readonly [string, string])[];
    termKey: string;
    value: number;
  }) {
    return school.within((db) =>
      db
        .insert(tables.termResults)
        .values(
          students.map((name) => ({
            calculated: { gradeKey: className.slice(0, 1), parts: [], value },
            classId: school.classId(className),
            classSubjectId: school.subjectId(className, "math"),
            closedAt: isClosed ? NOW : null,
            enrollmentId: school.enrollmentId(name),
            present: [],
            termKey,
          })),
        ),
    );
  }

  it("averages what's closed, beside the term before, and never shows a handful of students", async () => {
    const { schoolId } = school;
    const opened = await askSchool(seeResults, { measure: null, schoolId, termKey: null });
    const terms = opened.status === "ready" ? (opened.data?.terms ?? []) : [];
    const [before, now] = terms.slice(-2).map(({ key }) => key);

    if (!before || !now) {
      throw new Error("Expected two terms by December");
    }

    await close({ className: "6A", students: SIX_A, termKey: before, value: 7 });
    await close({ className: "6A", students: SIX_A, termKey: now, value: 9 });
    await close({ className: "6B", students: SIX_B, termKey: now, value: 7.9 });
    await close({ className: "6B", isClosed: false, students: SIX_B, termKey: before, value: 1 });
    await close({ className: "7A", students: SEVEN, termKey: now, value: 5 });
    await close({ className: "7B", students: SEVEN_B, termKey: now, value: 8 });
    await close({ className: "8A", students: EIGHT, termKey: now, value: 5 });

    await expect(
      askSchool(seeResults, { measure: null, schoolId, termKey: null }),
    ).resolves.toMatchObject({
      data: {
        cells: expect.arrayContaining([
          // Six at 9 and five at 7.9 is 8.5, by student and not by class.
          { before: 0.7, gradeKey: "6", share: 0.85, students: 11, subjectKey: "math" },
          { before: null, gradeKey: "7", share: 0.7, students: 12, subjectKey: "math" },
          { before: null, gradeKey: "8", share: null, students: 4, subjectKey: "math" },
        ]),
        classes: [
          { before: 0.7, name: "6A", share: 0.9 },
          { before: null, name: "6B", share: 0.79 },
          // With the grade's 70% beside it, 7B's own number would give 7A's four students away.
          { name: "7A", share: null },
          { name: "7B", share: null },
          { name: "8A", share: null },
        ],
        measure: "marks",
        measures: ["marks"],
        termKey: now,
      },
      status: "ready",
    });
  });
});
