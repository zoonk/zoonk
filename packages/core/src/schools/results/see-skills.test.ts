import { randomUUID } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { ready } from "../_test-utils/test-school";
import { askSchool } from "../access/run-school-capability";
import { seeResultSkills, seeStuckStudents } from "./see-skills";

const STUDENTS = ["Ana", "Ben", "Caio", "Dora", "Eli"].map((name) => [name, "Reis"] as const);
const [ANA] = STUDENTS;
const NOW = new Date("2026-10-14T18:00:00Z");

/** Two wrong is somebody who needs a hand. */
const answerTwice = ({
  skillId,
  verdict,
  ...work
}: {
  assignmentId: string;
  personId: string;
  skillId: string;
  verdict: "right" | "wrong";
  workId: string;
}) =>
  [0, 1].map((index) => ({
    ...work,
    answeredAt: NOW,
    questionKey: `${skillId}:${index}`,
    skillId,
    submissionId: randomUUID(),
    verdict,
    via: "screen" as const,
  }));

describe("the skills of one grade in one subject", () => {
  let school: Awaited<ReturnType<typeof makeOneSchool>>;
  let fine: string;
  let hard: string;

  beforeAll(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });

    school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: STUDENTS, subjects: ["math"] }],
    });

    ({ id: fine } = await skillFixture());
    ({ id: hard } = await skillFixture());

    const classId = school.classId("6A");

    await school.within(async (db) => {
      const { id: assignmentId } = foundRow(
        await db
          .insert(tables.assignments)
          .values({ classId, classSubjectId: school.subjectId("6A", "math"), kind: "practice" })
          .returning(),
      );

      for (const name of STUDENTS) {
        const personId = school.personId(name);

        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        const { id: workId } = await db
          .insert(tables.works)
          .values({
            assignmentId,
            classId,
            enrollmentId: school.enrollmentId(name),
            personId,
            state: "finished",
          })
          .returning()
          .then(foundRow);

        // oxlint-disable-next-line no-await-in-loop -- See above.
        await db
          .insert(tables.workAnswers)
          .values([
            ...answerTwice({ assignmentId, personId, skillId: fine, verdict: "right", workId }),
            ...answerTwice({
              assignmentId,
              personId,
              skillId: hard,
              verdict: name === ANA ? "wrong" : "right",
              workId,
            }),
          ]);
      }
    });
  });

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    await school.signIn();
  });

  it("says a skill is fine only when it has nobody to show", async () => {
    const square = { gradeKey: "6", schoolId: school.schoolId, subjectKey: "math", termKey: null };
    const seen = await askSchool(seeResultSkills, square);
    const skills = seen.status === "ready" ? seen.data.skills : [];

    const listStuck = async (skillId: string) => {
      const answer = await askSchool(seeStuckStudents, { ...square, skillId });
      return answer.status === "ready" ? answer.data.students.map(({ name }) => name) : null;
    };

    // The least known is first, and it's somebody's to help with at 80%.
    expect(skills.map(({ isFine, skillId }) => ({ isFine, skillId }))).toStrictEqual([
      { isFine: false, skillId: hard },
      { isFine: true, skillId: fine },
    ]);

    await expect(listStuck(hard)).resolves.toStrictEqual(["Ana Reis"]);
    await expect(listStuck(fine)).resolves.toStrictEqual([]);
  });

  it("looks at whoever was in the grade when the term ended, whatever happened since", async () => {
    const square = { gradeKey: "6", schoolId: school.schoolId, subjectKey: "math", termKey: "1" };

    vi.setSystemTime(new Date("2027-02-10T18:00:00Z"));
    await school.signIn();

    await school.within((db) =>
      db
        .update(tables.enrollments)
        .set({ endsOn: new Date("2027-01-29") })
        .where(eq(tables.enrollments.id, school.enrollmentId(["Ana", "Reis"]))),
    );

    const seen = await ready(askSchool(seeResultSkills, square));

    expect(seen.skills.find(({ skillId }) => skillId === hard)).toMatchObject({ isFine: false });

    await expect(
      ready(askSchool(seeStuckStudents, { ...square, skillId: hard })),
    ).resolves.toMatchObject({ students: [{ name: "Ana Reis" }] });
  });
});
