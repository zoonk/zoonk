import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { addAnswers } from "../_test-utils/add-answers";
import { makeOneSchool } from "../_test-utils/one-school";
import { askSchoolNow } from "../access/run-school-capability";
import { seeStanding } from "./see-standing";

const STUDENTS = [
  ["Ava", "Moss"],
  ["Ben", "Ito"],
  ["Chloe", "Adeyemi"],
  ["Diego", "Ramos"],
] as const;

describe("how a class stands", () => {
  it("counts who knows a skill by now, and leaves out who answered only once", async () => {
    const school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [...STUDENTS], subjects: ["math"] }],
    });

    const classSubjectId = school.subjectId("6A", "math");
    const skillId = randomUUID();

    await school.within(async (db) => {
      for (const [index, answers] of ["RRRR", "RWWW", "RW", "R"].entries()) {
        const name = STUDENTS[index] ?? STUDENTS[0];

        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        await addAnswers(db, {
          answers,
          classId: school.classId("6A"),
          classSubjectId,
          enrollmentId: school.enrollmentId(name),
          personId: school.personId(name),
          skillId,
        });
      }
    });

    await expect(
      askSchoolNow(seeStanding, { classSubjectId, skillIds: [skillId, randomUUID()] }),
    ).resolves.toMatchObject({
      data: {
        behind: [
          { personId: school.personId(STUDENTS[2]) },
          { personId: school.personId(STUDENTS[1]) },
        ],
        skills: [{ id: skillId, knows: 1, tried: 3 }],
      },
      status: "ready",
    });
  });
});
