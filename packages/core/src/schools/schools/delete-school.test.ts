import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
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

  await workInSchool(schoolId, async ({ db }) => {
    await db.schoolJoinAsk.create({ data: { userId } });

    const about = { personId };
    const place = { classId, classSubjectId };
    const enrollment = { classId, enrollmentId };
    const skillId = randomUUID();

    const assignment = await db.assignment.create({ data: { ...place, kind: "practice" } });

    const work = await db.work.create({
      data: { ...about, ...enrollment, assignmentId: assignment.id },
    });

    await db.workAnswer.create({
      data: {
        ...about,
        answeredAt: DAY,
        assignmentId: assignment.id,
        questionKey: "1",
        skillId,
        submissionId: randomUUID(),
        verdict: "right",
        via: "card",
        workId: work.id,
      },
    });

    await db.mastery.create({ data: { ...about, skillId } });

    const column = await db.markColumn.create({
      data: {
        ...place,
        assignmentId: assignment.id,
        key: assignment.id,
        termKey: "1",
        title: "Quiz",
      },
    });

    await db.mark.create({ data: { ...enrollment, columnId: column.id, number: 7 } });
    await db.termResult.create({ data: { ...enrollment, termKey: "1" } });

    const roll = await db.attendanceRoll.create({
      data: { classId: place.classId, day: DAY, takenAt: DAY },
    });

    await db.attendanceMark.create({
      data: { ...enrollment, code: "unexcused", meaning: "unexcused", rollId: roll.id },
    });

    await db.classSession.create({ data: { classSubjectId: place.classSubjectId, day: DAY } });

    const absence = await db.absence.create({ data: { ...about, day: DAY, state: "asked" } });

    await db.schoolMessage.create({
      data: {
        absenceId: absence.id,
        deliveries: { create: { personId: about.personId } },
        language: "en",
        words: "Is Ava coming?",
      },
    });

    await db.concern.create({ data: { ...about, seen: {}, why: "asked" } });

    await db.meetingSlot.create({
      data: { endsAt: DAY, how: "in person", startsAt: DAY, teacherId: about.personId },
    });

    await db.personNote.create({
      data: { ...about, area: "notes", happenedOn: DAY, kind: "good" },
    });

    await db.schoolConsent.create({
      data: {
        ...about,
        answer: true,
        answeredAt: DAY,
        answeredBy: "Maya",
        proof: {},
        purpose: "ai",
      },
    });

    await db.contact.create({ data: { ...about, address: "a@example.test", channel: "email" } });

    await db.schoolReceipt.create({
      data: { ...about, capability: "x", digest: "x", key: randomUUID(), outcome: "done" },
    });

    await db.recordHold.create({
      data: { ...about, askedBy: "A court", until: DAY, why: "A case" },
    });

    await db.schoolImport.create({ data: { content: "", fileName: "list.csv" } });

    await db.schoolHistory.createMany({
      data: {
        action: "see",
        actorName: "Paula",
        actorRole: "principal",
        area: "people",
        capability: "x",
        targetId: about.personId,
      },
    });

    await db.teachingPlan.create({
      data: { checks: {}, content: {}, itemsKey: "own", language: "en", version: 1 },
    });

    await db.writingTask.create({
      data: { checks: {}, content: {}, itemId: randomUUID(), language: "en", version: 1 },
    });

    await db.ownLesson.create({
      data: {
        gradeKey: "6",
        id: randomUUID(),
        madeById: about.personId,
        subjectKey: "math",
        title: "Our river",
      },
    });

    await db.curriculumFramework.create({
      data: {
        items: {
          create: {
            isTeachable: true,
            kind: "standard",
            lessons: { create: { lessonId: randomUUID() } },
            position: 1,
            publisherId: "1",
            skills: { create: { linkedBy: "us", share: 1, skillId } },
            text: "Our own",
          },
        },
        language: "en",
        name: "Our own",
        publisher: "Us",
        publisherId: "own",
        textUse: "thisSchool",
        version: "1",
      },
    });

    await db.readingText.create({
      data: {
        key: "own",
        language: "en",
        level: 1,
        measure: "fleschKincaid",
        text: "The cat sat.",
        title: "The cat",
        words: 3,
      },
    });

    await db.schoolKey.create({ data: { digest: randomUUID(), enrollmentId, kind: "card" } });

    await db.trainingLesson.create({
      data: { ...about, courseId: randomUUID(), lessonId: randomUUID(), version: 1 },
    });

    await oweSchoolWork(db, {
      dueAt: new Date("2099-01-01"),
      kind: "tellAbsence",
      rowId: absence.id,
    });
  });
}

async function countRows(schoolId: string): Promise<Record<string, number>> {
  const counted = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('role', 'zoonk_schools_owner', true)`;

    return DELETED_IN_ORDER.reduce<Promise<[string, number][]>>(async (earlier, table) => {
      const done = await earlier;

      const [row] = await tx.$queryRawUnsafe<{ count: number }[]>(
        `SELECT count(*)::int AS count FROM ${table} WHERE school_id = $1::uuid`,
        schoolId,
      );

      return [...done, [table, row?.count ?? 0]];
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

    await expect(prisma.school.count({ where: { id: home.schoolId } })).resolves.toBe(0);
    await expect(prisma.organization.count({ where: { id: home.schoolId } })).resolves.toBe(0);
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
