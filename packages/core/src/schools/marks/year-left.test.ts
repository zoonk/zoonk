import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { closeTerms, writeColumns, writeDays } from "../_test-utils/term-marks";
import { askSchool } from "../access/run-school-capability";
import { readYear } from "../years/saved-year";
import { seePapers } from "./papers";

const ANA = ["Ana", "Sol"] as const;
const SUBJECTS = ["math", "portuguese"] as const;

describe("a year that can't close yet", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Otherwise its principal finds no button on the last day, and nothing that says why. */
  it("says what a year waits for from its last week on, and where each thing is done", async () => {
    vi.setSystemTime(new Date("2026-03-02T12:00:00Z"));

    const school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [ANA], subjects: SUBJECTS }],
      place: "BR",
      year: 2026,
    });

    const { rules } = await school.within((db) => readYear(db, school.yearId));
    const termKeys = rules.terms.map(({ key }) => key);

    const readLeft = async () => {
      const answer = await askSchool(seePapers, { classId: school.classId("6A") });
      return answer.status === "ready" ? answer.data.year.left : answer;
    };

    await expect(readLeft()).resolves.toBeNull();

    vi.setSystemTime(new Date(`${rules.ends}T12:00:00Z`));

    await writeColumns(
      school,
      termKeys.map((termKey) => ({ className: "6A", marks: [[ANA, 8]], subject: "math", termKey })),
    );

    await closeTerms({ className: "6A", school, subject: "math", termKeys: termKeys.slice(0, -1) });

    await expect(readLeft()).resolves.toStrictEqual({
      attendance: true,
      subjects: [
        {
          id: school.subjectId("6A", "portuguese"),
          isUnused: true,
          owesRecovery: false,
          terms: termKeys,
        },
        {
          id: school.subjectId("6A", "math"),
          isUnused: false,
          owesRecovery: false,
          terms: termKeys.slice(-1),
        },
      ],
    });

    await writeDays({ className: "6A", days: 1, missed: [], rules, school, students: [ANA] });

    await expect(readLeft()).resolves.toMatchObject({ attendance: false });
  });
});
