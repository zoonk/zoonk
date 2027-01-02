import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type OneSchool, writeResults } from "../_test-utils/term-marks";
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

const math = (gradeKey: string) => ({
  average: null,
  averageBefore: null,
  before: null,
  gradeKey,
  share: null,
  students: null,
  subjectKey: "math",
});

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

  type Result = Parameters<typeof writeResults>[1];

  const close = (result: Omit<Result, "closedAt"> & { closedAt?: null }) =>
    writeResults(school, { closedAt: NOW, ...result });

  it("averages what's closed, beside the term before, and never shows a handful of students", async () => {
    const { schoolId } = school;
    const opened = await askSchool(seeResults, { measure: null, schoolId, termKey: null });
    const terms = opened.status === "ready" ? (opened.data?.terms ?? []) : [];
    const [before, now] = terms.slice(-2).map(({ key }) => key);

    if (!before || !now) {
      throw new Error("Expected two terms by December");
    }

    await close({ className: "6A", students: SIX_A, termKey: before, value: 7 });

    // A new term has nothing until its marks close, so the one before it opens first.
    await expect(
      askSchool(seeResults, { measure: null, schoolId, termKey: null }),
    ).resolves.toMatchObject({ data: { termKey: before } });

    await close({ className: "6A", students: SIX_A, termKey: now, value: 9 });
    await close({ className: "6B", students: SIX_B, termKey: now, value: 7.9 });
    await close({ className: "6B", closedAt: null, students: SIX_B, termKey: before, value: 1 });
    await close({ className: "7A", students: SEVEN, termKey: now, value: 5 });
    await close({ className: "7B", students: SEVEN_B, termKey: now, value: 8 });
    await close({ className: "8A", students: EIGHT, termKey: now, value: 5 });

    await expect(
      askSchool(seeResults, { measure: null, schoolId, termKey: null }),
    ).resolves.toMatchObject({
      data: {
        cells: expect.arrayContaining([
          // Six at 9 and five at 7.9 is 8.5, by student and not by class.
          { ...math("6"), average: 8.5, averageBefore: 7, before: 0.7, share: 0.85, students: 11 },
          { ...math("7"), average: 7, share: 0.7, students: 12 },
          math("8"),
        ]),
        classes: [
          { average: 9, averageBefore: 7, before: 0.7, name: "6A", share: 0.9 },
          { average: 7.9, before: null, name: "6B", share: 0.79 },
          // With the grade's 70% beside it, 7B's own number would give 7A's four students away.
          { average: null, name: "7A", share: null },
          { average: null, name: "7B", share: null },
          { average: null, name: "8A", share: null },
        ],
        measure: "marks",
        measures: ["marks"],
        termKey: now,
      },
      status: "ready",
    });
  });
});
