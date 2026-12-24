import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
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
  it("counts who gets a skill right by now, and names who needs less in the way", async () => {
    const school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [...STUDENTS], subjects: ["math"] }],
    });

    const classId = school.classId("6A");
    const classSubjectId = school.subjectId("6A", "math");
    const skillId = randomUUID();
    const now = new Date();

    await school.within(async (db) => {
      const assignment = await db.assignment.create({
        data: { classId, classSubjectId, kind: "practice" },
      });

      const answer = async (
        [name, right, wrong]: readonly [(typeof STUDENTS)[number], number, number],
        state: "learning" | "mastered",
      ) => {
        const personId = school.personId(name);
        await db.mastery.create({ data: { personId, skillId, state } });

        const work = await db.work.create({
          data: {
            assignmentId: assignment.id,
            classId,
            enrollmentId: school.enrollmentId(name),
            personId,
          },
        });

        await db.workAnswer.createMany({
          data: Array.from({ length: right + wrong }, (_, index) => ({
            answeredAt: now,
            assignmentId: assignment.id,
            personId,
            questionKey: String(index),
            skillId,
            submissionId: randomUUID(),
            verdict: index < right ? ("right" as const) : ("wrong" as const),
            via: "card" as const,
            workId: work.id,
          })),
        });
      };

      // One transaction has one connection.
      await answer([STUDENTS[0], 4, 0], "learning");
      await answer([STUDENTS[1], 1, 3], "learning");
      await answer([STUDENTS[2], 1, 1], "mastered");
      await answer([STUDENTS[3], 1, 0], "learning");
    });

    await expect(
      askSchoolNow(seeStanding, { classSubjectId, skillIds: [skillId, randomUUID()] }),
    ).resolves.toMatchObject({
      data: {
        behind: [
          { personId: school.personId(STUDENTS[1]) },
          { personId: school.personId(STUDENTS[3]) },
        ],
        skills: [{ id: skillId, knows: 2, tried: 4 }],
      },
      status: "ready",
    });
  });
});
