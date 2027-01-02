import { randomUUID } from "node:crypto";
import { eq, tables } from "@zoonk/db";
import { beforeEach, describe, expect, it } from "vitest";
import { addAnswers } from "../_test-utils/add-answers";
import { makeOneSchool } from "../_test-utils/one-school";
import { type SeededName } from "../seed/seeded-ids";
import { readSkillLevels } from "./read-skill-levels";

const AVA = ["Ava", "Moss"] as const;
/** The same child, typed in twice. */
const AVA_M = ["Ava M.", "Moss"] as const;
const SCHOOL = { timeZone: "America/Chicago" };
const day = (date: number) => new Date(Date.UTC(2026, 8, date, 15));

describe(readSkillLevels, () => {
  let school: Awaited<ReturnType<typeof makeOneSchool>>;
  let skillId: string;

  beforeEach(async () => {
    skillId = randomUUID();

    school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [AVA, AVA_M], subjects: ["math"] }],
    });
  });

  const answer = (answers: string, startsAt: Date, name: SeededName = AVA) =>
    school.within((db) =>
      addAnswers(db, {
        answers,
        classId: school.classId("6A"),
        classSubjectId: school.subjectId("6A", "math"),
        enrollmentId: school.enrollmentId(name),
        personId: school.personId(name),
        skillId,
        startsAt,
      }),
    );

  const read = (asked: { now?: Date; teaches?: boolean; until?: Date } = {}) =>
    school.within((db) =>
      readSkillLevels({
        db,
        now: day(30),
        personIds: [school.personId(AVA)],
        school: SCHOOL,
        teaches: true,
        ...asked,
      }),
    );

  it("goes by the last four, whenever a phone that was offline sends them", async () => {
    await answer("RRR", day(10));
    await answer("WWWW", day(2));

    await expect(read()).resolves.toMatchObject([{ level: "knows", right: 3, skillId }]);
  });

  it("counts what they said under another record that turned out to be theirs", async () => {
    await answer("WW", day(3));
    await answer("RRR", day(4), AVA_M);
    const personId = school.personId(AVA);

    await school.within((db) =>
      db
        .update(tables.schoolPeople)
        .set({ mergedIntoId: personId })
        .where(eq(tables.schoolPeople.id, school.personId(AVA_M))),
    );

    await expect(read()).resolves.toMatchObject([{ level: "knows", personId, right: 3 }]);
  });

  it("counts a question once, by its newest answer, whatever asked it", async () => {
    const itemId = randomUUID();
    const lesson = await answer("W", day(3));
    const practice = await answer("R", day(4));
    await answer("R", day(5));

    await school.within(async (db) => {
      for (const { workId } of [lesson, practice]) {
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        await db
          .update(tables.workAnswers)
          .set({ itemId })
          .where(eq(tables.workAnswers.workId, workId));
      }
    });

    await expect(read()).resolves.toMatchObject([{ level: "knows", right: 2 }]);
  });

  it("counts a first try alone, and nothing somebody still has to read", async () => {
    await answer("WW", day(3));
    const later = await answer("RR", day(4));
    const waiting = await answer("RR", day(5));

    await school.within(async (db) => {
      const { workId } = tables.workAnswers;
      await db.update(tables.workAnswers).set({ round: 2 }).where(eq(workId, later.workId));

      await db
        .update(tables.workAnswers)
        .set({ verdict: "waiting" })
        .where(eq(workId, waiting.workId));
    });

    await expect(read()).resolves.toMatchObject([{ level: "needsHand", right: 0 }]);
  });

  it("says nothing of a test to whoever may not read it yet, and goes on saying what came before", async () => {
    await answer("RR", day(3));
    const { assignmentId } = await answer("WWWW", day(4));

    await school.within((db) =>
      db
        .update(tables.assignments)
        .set({ kind: "test", rules: { window: { firstDay: "2026-09-04", lastDay: "2026-09-18" } } })
        .where(eq(tables.assignments.id, assignmentId)),
    );

    const during = { now: day(10), teaches: false };

    await expect(read(during)).resolves.toMatchObject([{ level: "knows" }]);

    await expect(read({ ...during, teaches: true })).resolves.toMatchObject([
      { level: "needsHand" },
    ]);

    await expect(read({ teaches: false })).resolves.toMatchObject([{ level: "needsHand" }]);
  });

  it("keeps what came before a practice they did over and over", async () => {
    await answer("R", day(1));
    const itemIds = Array.from({ length: 3 }, () => randomUUID());

    for (const date of [2, 3, 4, 5, 6, 7]) {
      // oxlint-disable-next-line no-await-in-loop -- One after another, as they did them.
      const { workId } = await answer("RRW", day(date));

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await school.within(async (db) => {
        const asked = await db.query.workAnswers.findMany({
          orderBy: { answeredAt: "asc" },
          where: { workId },
        });

        for (const [index, { id }] of asked.entries()) {
          // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
          await db
            .update(tables.workAnswers)
            .set({ itemId: itemIds[index] })
            .where(eq(tables.workAnswers.id, id));
        }
      });
    }

    await expect(read()).resolves.toMatchObject([{ level: "knows", right: 3 }]);
  });

  it("goes by the last time they took a test, even handed in empty", async () => {
    await answer("RR", day(3));
    const { assignmentId } = await answer("WWW", day(4));

    await school.within(async (db) => {
      await db
        .update(tables.assignments)
        .set({ kind: "test" })
        .where(eq(tables.assignments.id, assignmentId));

      await db
        .insert(tables.works)
        .values({
          assignmentId,
          classId: school.classId("6A"),
          enrollmentId: school.enrollmentId(AVA),
          finishedAt: day(20),
          personId: school.personId(AVA),
          state: "finished",
          try: 2,
        });
    });

    await expect(read()).resolves.toMatchObject([{ level: "knows", right: 2 }]);

    // In a term that ended before they took it again.
    await expect(read({ until: day(10) })).resolves.toMatchObject([
      { level: "needsHand", right: 1 },
    ]);
  });
});
