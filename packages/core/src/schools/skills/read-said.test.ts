import { randomUUID } from "node:crypto";
import { eq, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { addAnswers } from "../_test-utils/add-answers";
import { makeOneSchool } from "../_test-utils/one-school";
import { listReadable } from "./read-said";

const AVA = ["Ava", "Moss"] as const;
const day = (date: number) => new Date(Date.UTC(2026, 8, date, 15));

describe(listReadable, () => {
  it("keeps a test other classes still have to take from whoever doesn't teach this one", async () => {
    const school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [AVA], subjects: ["math"] }],
    });

    const answerIds = await school.within(async (db) => {
      const { assignmentId } = await addAnswers(db, {
        answers: "RW",
        classId: school.classId("6A"),
        classSubjectId: school.subjectId("6A", "math"),
        enrollmentId: school.enrollmentId(AVA),
        personId: school.personId(AVA),
        skillId: randomUUID(),
        startsAt: day(4),
      });

      await db
        .update(tables.assignments)
        .set({ kind: "test", rules: { window: { firstDay: "2026-09-04", lastDay: "2026-09-18" } } })
        .where(eq(tables.assignments.id, assignmentId));

      const answers = await db.query.workAnswers.findMany({ where: { assignmentId } });
      return answers.map(({ id }) => id);
    });

    const read = (asked: { now: Date; teaches: boolean }) =>
      school.within((db) =>
        listReadable({
          ...asked,
          answerIds,
          db,
          school: { timeZone: "America/Chicago" },
          subjects: [{ seesTests: true, subjectKey: "math" }],
        }),
      );

    await expect(read({ now: day(10), teaches: false })).resolves.toStrictEqual([]);
    await expect(read({ now: day(10), teaches: true })).resolves.toStrictEqual(answerIds);
    await expect(read({ now: day(20), teaches: false })).resolves.toStrictEqual(answerIds);
  });
});
