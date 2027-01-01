import { randomUUID } from "node:crypto";
import { db, eq, foundRow, sql, tables } from "@zoonk/db";
import { closedSchoolModels } from "@zoonk/db/school-models";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { type WorldPlace, makeSchoolWorld } from "../_test-utils/school-world";
import { workInSchool } from "../access/work-in-school";
import { oweSchoolWork } from "../due/school-due";
import { deleteSchool } from "./delete-school";
import { DELETED_IN_ORDER } from "./deleted-in-order";

const DAY = new Date("2026-09-01");

/** One row in every table that the world leaves empty. */
async function fill({ classId, classSubjectId, enrollmentId, personId, schoolId }: WorldPlace) {
  const { id: userId } = await userFixture();

  await workInSchool(schoolId, async ({ db: client }) => {
    await client.insert(tables.schoolJoinAsks).values({ userId });

    const about = { personId };
    const place = { classId, classSubjectId };
    const enrollment = { classId, enrollmentId };
    const skillId = randomUUID();

    const assignment = foundRow(
      await client
        .insert(tables.assignments)
        .values({ ...place, kind: "practice" })
        .returning(),
    );

    const work = foundRow(
      await client
        .insert(tables.works)
        .values({ ...about, ...enrollment, assignmentId: assignment.id })
        .returning(),
    );

    await client
      .insert(tables.workAnswers)
      .values({
        ...about,
        answeredAt: DAY,
        assignmentId: assignment.id,
        questionKey: "1",
        skillId,
        submissionId: randomUUID(),
        verdict: "right",
        via: "card",
        workId: work.id,
      });

    await client.insert(tables.masteries).values({ ...about, skillId });

    const column = foundRow(
      await client
        .insert(tables.markColumns)
        .values({
          ...place,
          assignmentId: assignment.id,
          key: assignment.id,
          termKey: "1",
          title: "Quiz",
        })
        .returning(),
    );

    await client.insert(tables.marks).values({ ...enrollment, columnId: column.id, number: 7 });
    await client.insert(tables.termResults).values({ ...enrollment, termKey: "1" });

    const roll = foundRow(
      await client
        .insert(tables.attendanceRolls)
        .values({ classId: place.classId, day: DAY, takenAt: DAY })
        .returning(),
    );

    await client
      .insert(tables.attendanceMarks)
      .values({ ...enrollment, code: "unexcused", meaning: "unexcused", rollId: roll.id });

    await client
      .insert(tables.classSessions)
      .values({ classSubjectId: place.classSubjectId, day: DAY });

    const absence = foundRow(
      await client
        .insert(tables.absences)
        .values({ ...about, day: DAY, state: "asked" })
        .returning(),
    );

    const message = await client
      .insert(tables.schoolMessages)
      .values({ absenceId: absence.id, language: "en", words: "Is Ava coming?" })
      .returning()
      .then(foundRow);

    await client
      .insert(tables.messageDeliveries)
      .values({ messageId: message.id, personId: about.personId });

    await client.insert(tables.concerns).values({ ...about, seen: {}, why: "asked" });

    await client
      .insert(tables.meetingSlots)
      .values({ endsAt: DAY, how: "in person", startsAt: DAY, teacherId: about.personId });

    await client
      .insert(tables.personNotes)
      .values({ ...about, area: "notes", happenedOn: DAY, kind: "good" });

    await client
      .insert(tables.schoolConsents)
      .values({
        ...about,
        answer: true,
        answeredAt: DAY,
        answeredBy: "Maya",
        proof: {},
        purpose: "ai",
      });

    await client
      .insert(tables.contacts)
      .values({ ...about, address: "a@example.test", channel: "email" });

    await client.insert(tables.studentCourses).values({ ...about, courseId: randomUUID() });

    await client
      .insert(tables.studentWords)
      .values({ ...about, language: "es", text: "hola", wordId: randomUUID() });

    await client.insert(tables.studentEmails).values({ ...about, address: "s@example.test" });

    await client
      .insert(tables.schoolReceipts)
      .values({ ...about, capability: "x", digest: "x", key: randomUUID(), outcome: "done" });

    await client
      .insert(tables.recordHolds)
      .values({ ...about, askedBy: "A court", until: DAY, why: "A case" });

    await client.insert(tables.schoolImports).values({ content: "", fileName: "list.csv" });

    await client
      .insert(tables.schoolHistories)
      .values({
        action: "see",
        actorName: "Paula",
        actorRole: "principal",
        area: "people",
        capability: "x",
        targetId: about.personId,
      });

    await client
      .insert(tables.teachingPlans)
      .values({ checks: {}, content: {}, itemsKey: "own", language: "en", version: 1 });

    await client
      .insert(tables.writingTasks)
      .values({ checks: {}, content: {}, itemId: randomUUID(), language: "en", version: 1 });

    await client
      .insert(tables.ownLessons)
      .values({
        gradeKey: "6",
        id: randomUUID(),
        madeById: about.personId,
        subjectKey: "math",
        title: "Our river",
      });

    const framework = await client
      .insert(tables.curriculumFrameworks)
      .values({
        language: "en",
        name: "Our own",
        publisher: "Us",
        publisherId: "own",
        textUse: "thisSchool",
        version: "1",
      })
      .returning()
      .then(foundRow);

    const item = await client
      .insert(tables.curriculumItems)
      .values({
        frameworkId: framework.id,
        isTeachable: true,
        kind: "standard",
        position: 1,
        publisherId: "1",
        text: "Our own",
      })
      .returning()
      .then(foundRow);

    await client
      .insert(tables.curriculumItemLessons)
      .values({ itemId: item.id, lessonId: randomUUID() });

    await client
      .insert(tables.curriculumItemSkills)
      .values({ itemId: item.id, linkedBy: "us", share: 1, skillId });

    await client
      .insert(tables.readingTexts)
      .values({
        key: "own",
        language: "en",
        level: 1,
        measure: "fleschKincaid",
        text: "The cat sat.",
        title: "The cat",
        words: 3,
      });

    await client
      .insert(tables.schoolKeys)
      .values({ digest: randomUUID(), enrollmentId, kind: "card" });

    await client
      .insert(tables.trainingLessons)
      .values({ ...about, courseId: randomUUID(), lessonId: randomUUID(), version: 1 });

    const round = await client
      .insert(tables.testRounds)
      .values({ title: "March test" })
      .returning({ id: tables.testRounds.id })
      .then(foundRow);

    const subject = { gradeKey: "6", subjectKey: "math" };
    await client.insert(tables.roundTests).values({ ...subject, content: {}, roundId: round.id });
    await client.insert(tables.resultTallies).values({ ...subject, about: "whole", students: 5 });

    await oweSchoolWork(client, {
      dueAt: new Date("2099-01-01"),
      kind: "tellAbsence",
      rowId: absence.id,
    });
  });
}

async function countRows(schoolId: string): Promise<Record<string, number>> {
  const counted = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('role', 'zoonk_schools_owner', true)`);

    return DELETED_IN_ORDER.reduce<Promise<[string, number][]>>(async (earlier, table) => {
      const done = await earlier;

      const { rows } = await tx.execute<{ count: number }>(sql`
        SELECT count(*)::int AS count FROM ${sql.identifier(table)} WHERE school_id = ${schoolId}::uuid`);

      return [...done, [table, rows[0]?.count ?? 0]];
    }, Promise.resolve([]));
  });

  return Object.fromEntries(counted);
}

describe(deleteSchool, () => {
  it("takes every row of the school, in every table, and none of the next one's", async () => {
    const { home, sibling } = await makeSchoolWorld();
    await Promise.all([fill(home), fill(sibling)]);

    const [before, kept] = await Promise.all([
      countRows(home.schoolId),
      countRows(sibling.schoolId),
    ]);

    // A table with no row here would prove nothing about its place in the order.
    expect(Object.keys(before).filter((table) => before[table] === 0)).toStrictEqual([]);

    await deleteSchool(home.schoolId);

    const after = await countRows(home.schoolId);

    expect(Object.values(after).every((count) => count === 0)).toBe(true);
    await expect(countRows(sibling.schoolId)).resolves.toStrictEqual(kept);

    await expect(db.$count(tables.schools, eq(tables.schools.id, home.schoolId))).resolves.toBe(0);

    await expect(
      db.$count(tables.organizations, eq(tables.organizations.id, home.schoolId)),
    ).resolves.toBe(0);
  });

  it("names every closed table, so a new one can't stay behind", () => {
    expect([...DELETED_IN_ORDER].toSorted((a, b) => a.localeCompare(b))).toStrictEqual(
      closedSchoolModels.map(({ table }) => table).toSorted((a, b) => a.localeCompare(b)),
    );
  });

  it("refuses to run for no school, and for everyone's library", async () => {
    await expect(deleteSchool("")).rejects.toThrow("A school's id is needed");

    await expect(deleteSchool("00000000-0000-0000-0000-000000000000")).rejects.toThrow(
      "A school's id is needed",
    );
  });
});
