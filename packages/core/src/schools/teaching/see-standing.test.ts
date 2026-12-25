import { randomUUID } from "node:crypto";
import { foundRow, tables } from "@zoonk/db";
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
  it("counts who gets a skill right by now, and leaves out who answered only once", async () => {
    const school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [...STUDENTS], subjects: ["math"] }],
    });

    const classId = school.classId("6A");
    const classSubjectId = school.subjectId("6A", "math");
    const skillId = randomUUID();
    const now = new Date();

    await school.within(async (db) => {
      const assignment = await db
        .insert(tables.assignments)
        .values({ classId, classSubjectId, kind: "practice" })
        .returning()
        .then(foundRow);

      const answer = async (
        [name, right, wrong]: readonly [(typeof STUDENTS)[number], number, number],
        state: "learning" | "mastered",
      ) => {
        const personId = school.personId(name);
        await db.insert(tables.masteries).values({ personId, skillId, state });

        const work = await db
          .insert(tables.works)
          .values({
            assignmentId: assignment.id,
            classId,
            enrollmentId: school.enrollmentId(name),
            personId,
          })
          .returning()
          .then(foundRow);

        await db
          .insert(tables.workAnswers)
          .values(
            Array.from({ length: right + wrong }, (_, index) => ({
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
          );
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
        behind: [{ personId: school.personId(STUDENTS[1]) }],
        skills: [{ id: skillId, knows: 2, tried: 3 }],
      },
      status: "ready",
    });
  });
});
