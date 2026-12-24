import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { keepPrivateBlobsInMemory } from "../../_test-utils/blob-uploads";
import { type SchoolWorld, type WorldPlace, makeSchoolWorld } from "../_test-utils/school-world";
import { changeSchool } from "../access/run-school-capability";
import { seal } from "../access/seal";
import { workInSchool } from "../access/work-in-school";
import { sealWords } from "../work/own-words";
import { deleteAsOwner } from "./as-owner";
import { deleteClosedSchool, tendClosedSchool } from "./delete-closed-school";
import { readDeletions } from "./deletion-log";
import { deleteAboutChild, forgetChild, forgetChildRecords } from "./forget-child";
import { forgetOldRecords } from "./forget-old-records";
import { holdRecords } from "./hold-records";
import { readTables } from "./read-tables";

const DAY = new Date("2026-09-08");
/** Long after the world's school year, by every kind's time. */
const YEARS_LATER = new Date("2031-01-15");
const PDF = { bytes: new TextEncoder().encode("%PDF-1.7"), contentType: "application/pdf" };

/** Everything somebody may write about a student, each with a word found nowhere else. */
async function writeLife(
  { classId, classSubjectId, enrollmentId, personId, schoolId }: WorldPlace,
  word: string,
): Promise<string[]> {
  return workInSchool(schoolId, async ({ db }) => {
    const ofClass = { classId, classSubjectId };
    const workFile = `schools/${schoolId}/work/${randomUUID()}.pdf`;
    const answerFile = `schools/${schoolId}/messages/${randomUUID()}/paper.pdf`;

    await db.personNote.create({
      data: { area: "health", happenedOn: DAY, kind: "asthma", personId, words: seal(word) },
    });

    await db.concern.create({ data: { personId, seen: { said: word }, why: "askedForPerson" } });

    await db.schoolMessage.create({
      data: {
        aboutId: personId,
        createdAt: DAY,
        deliveries: {
          create: { answer: { choice: "file", file: answerFile, words: seal(word) }, personId },
        },
        language: "en",
        words: word,
      },
    });

    const assignment = await db.assignment.create({ data: { ...ofClass, kind: "test" } });

    const work = await db.work.create({
      data: {
        assignmentId: assignment.id,
        classId,
        enrollmentId,
        fileUrls: [workFile],
        personId,
        reply: word,
        words: sealWords([word]),
      },
    });

    await db.workAnswer.create({
      data: {
        answer: { text: word },
        answeredAt: DAY,
        assignmentId: assignment.id,
        personId,
        points: 2,
        questionKey: "1",
        submissionId: randomUUID(),
        verdict: "right",
        via: "screen",
        words: seal(word),
        workId: work.id,
      },
    });

    const column = await db.markColumn.create({
      data: { ...ofClass, key: assignment.id, termKey: "1", title: "Quiz" },
    });

    await db.mark.create({ data: { classId, columnId: column.id, enrollmentId, number: 88 } });

    await db.schoolHistory.createMany({
      data: ["health", "messages", "work"].map((area) => ({
        action: "change" as const,
        actorName: "Paula",
        actorRole: "principal",
        after: { words: seal(word) },
        area,
        capability: "x",
        createdAt: DAY,
        personId,
        targetId: personId,
      })),
    });

    return [workFile, answerFile];
  }).then((files) => files ?? []);
}

/** All a school has, opened as its download opens it. */
async function readEverything(schoolId: string): Promise<string> {
  return JSON.stringify(await Array.fromAsync(readTables(schoolId)));
}

const isSchools = ({ owner }: { owner: string }) => owner === "zoonk_schools_owner";
const look = (name: string) => `SELECT 1 FROM "${name}" AS row WHERE row::text LIKE $1 LIMIT 1`;

/** Every row of every table in the database, whoever owns it, that has these words anywhere. */
async function findInDatabase(words: string): Promise<string[]> {
  const tables = await prisma.$queryRaw<{ name: string; owner: string }[]>`
    SELECT tablename AS name, tableowner AS owner FROM pg_tables WHERE schemaname = 'public'`;

  const inSchools = await deleteAsOwner(async (db) => {
    const found: string[] = [];

    for (const { name } of tables.filter((table) => isSchools(table))) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const rows = await db.$queryRawUnsafe<unknown[]>(look(name), `%${words}%`);
      found.push(...rows.map(() => name));
    }

    return found;
  });

  const elsewhere = await Promise.all(
    tables
      .filter((table) => !isSchools(table))
      .map(async ({ name }) => {
        const rows = await prisma.$queryRawUnsafe<unknown[]>(look(name), `%${words}%`);
        return rows.map(() => name);
      }),
  );

  return [...inSchools, ...elsewhere.flat()];
}

describe("records whose time is over", () => {
  let world: SchoolWorld;
  let blobs: ReturnType<typeof keepPrivateBlobsInMemory>;

  beforeEach(async () => {
    blobs = keepPrivateBlobsInMemory();
    vi.mocked(sendEmail).mockClear();
    vi.mocked(sendEmail).mockResolvedValue({ data: new Response(), error: null });
    world = await makeSchoolWorld();
  });

  function keepFiles(paths: readonly string[]) {
    for (const path of paths) {
      blobs.set(path, PDF);
    }
  }

  it("go by their own dates, with their files and what the history said, and grades stay", async () => {
    const { schoolId } = world.home;
    keepFiles(await writeLife(world.home, "ZEBRAVOX"));

    await forgetOldRecords({ now: new Date("2026-10-01"), schoolId });

    await expect(readEverything(schoolId)).resolves.toContain("ZEBRAVOX");
    expect(blobs.size).toBe(2);

    await forgetOldRecords({ now: YEARS_LATER, schoolId });

    const left = await readEverything(schoolId);

    expect(left).not.toContain("ZEBRAVOX");
    expect(blobs.size).toBe(0);

    // How the test went and the mark are the grade.
    await workInSchool(schoolId, async ({ db }) => {
      await expect(db.mark.count({ where: { number: 88 } })).resolves.toBe(1);

      await expect(db.workAnswer.findMany()).resolves.toMatchObject([
        { points: 2, verdict: "right" },
      ]);

      // A US school's law keeps who opened what, without what it said.
      await expect(
        db.schoolHistory.findMany({ where: { capability: "x" } }),
      ).resolves.toMatchObject([{ after: null }, { after: null }, { after: null }]);
    });
  });

  it("stay while a hold names them, for that student alone", async () => {
    const { schoolId } = world.home;
    keepFiles(await writeLife(world.home, "HELDWORD"));
    keepFiles(await writeLife(world.homeElsewhere, "FREEWORD"));

    await expect(
      world.as("principal", () =>
        changeSchool(holdRecords, {
          askedBy: "The county court",
          personId: world.home.personId,
          schoolId,
          until: "2031-06-30",
          why: "An open case",
        }),
      ),
    ).resolves.toMatchObject({ status: "ready" });

    await forgetOldRecords({ now: YEARS_LATER, schoolId });

    const left = await readEverything(schoolId);

    expect(left).toContain("HELDWORD");
    expect(left).not.toContain("FREEWORD");
    expect(blobs.size).toBe(2);

    // Its last day passed.
    await forgetOldRecords({ now: new Date("2031-07-15"), schoolId });

    await expect(readEverything(schoolId)).resolves.not.toContain("HELDWORD");
  });

  it("are forgotten when a family asks, once the child left, and again on a restored backup", async () => {
    const { enrollmentId, personId, schoolId } = world.home;
    keepFiles(await writeLife(world.home, "CHILDWORD"));

    const ask = () => world.as("office", () => changeSchool(forgetChildRecords, { personId }));

    await expect(ask()).resolves.toMatchObject({ reason: "stillHere", status: "refused" });

    await workInSchool(schoolId, ({ db }) =>
      db.enrollment.update({ data: { endsOn: DAY }, where: { id: enrollmentId } }),
    );

    await expect(ask()).resolves.toMatchObject({ status: "ready" });

    await forgetChild({ personId, schoolId });

    await expect(readEverything(schoolId)).resolves.not.toContain("CHILDWORD");
    await expect(readEverything(schoolId)).resolves.toContain("Ava Moss");

    // The log has ids alone, and is all a backup from before needs.
    const log = [...blobs].find(([path]) => path.startsWith("deleted-schools/"));

    expect(new TextDecoder().decode(log?.[1].bytes)).not.toContain("Ava");

    await writeLife(world.home, "CHILDWORD");
    const [deletion] = await readDeletions();

    expect(deletion).toMatchObject({ personId, schoolId });

    await deleteAboutChild({ personId: deletion?.personId ?? "", schoolId });

    await expect(readEverything(schoolId)).resolves.not.toContain("CHILDWORD");
  });

  it("go with a school that left, after a last word, and its name is in no table and no folder", async () => {
    const { schoolId } = world.home;
    const surname = `Quill${randomUUID().slice(0, 8)}`;
    keepFiles(await writeLife(world.home, surname));

    await workInSchool(schoolId, ({ db }) =>
      db.schoolPerson.update({
        data: { familyName: surname, searchName: surname },
        where: { id: world.home.personId },
      }),
    );

    const tables = await findInDatabase(surname);

    expect(tables).toStrictEqual(expect.arrayContaining(["school_people", "school_messages"]));

    await prisma.subscription.updateMany({
      data: { periodEnd: new Date(Date.now() - 121 * MS_PER_DAY) },
      where: { referenceId: { in: [schoolId, world.townId] } },
    });

    await expect(tendClosedSchool({ schoolId })).resolves.toStrictEqual({ is: "told" });
    await expect(tendClosedSchool({ schoolId })).resolves.toStrictEqual({ is: "waiting" });

    const later = new Date(Date.now() + 15 * MS_PER_DAY);

    await expect(tendClosedSchool({ now: later, schoolId })).resolves.toMatchObject({
      is: "deletable",
      school: { schoolId },
    });

    // A first look says no until its last days are over.
    await expect(deleteClosedSchool(schoolId)).resolves.toBe("stays");
    await expect(deleteClosedSchool(schoolId, { now: later })).resolves.toBe("deleted");

    await expect(findInDatabase(surname)).resolves.toStrictEqual([]);

    expect([...blobs.keys()].filter((path) => path.includes(`schools/${schoolId}/`))).toHaveLength(
      0,
    );

    await expect(prisma.school.count({ where: { id: world.sibling.schoolId } })).resolves.toBe(1);
  });

  it("of a held student stay whole when the rest of a closed school goes, with who wrote to them", async () => {
    const { personId, schoolId } = world.home;
    await writeLife(world.home, "HELDWORD");
    await writeLife(world.homeElsewhere, "FREEWORD");
    const teacherId = world.staffId("homeroom");

    await workInSchool(schoolId, async ({ db }) => {
      await db.schoolMessage.create({
        data: { aboutId: personId, language: "en", senderId: teacherId, words: "TEACHERWORD" },
      });

      // To the whole class: the held child's family and another's.
      await db.schoolMessage.create({
        data: {
          deliveries: {
            create: [
              { childIds: [personId], personId },
              { answer: { choice: "OTHERFAMILY" }, personId: world.homeElsewhere.personId },
            ],
          },
          language: "en",
          senderId: teacherId,
          words: "CLASSWORD",
        },
      });

      await db.recordHold.create({
        data: { askedBy: "A court", personId, until: new Date("2099-01-01"), why: "A case" },
      });
    });

    await prisma.subscription.updateMany({
      data: { periodEnd: new Date(Date.now() - 121 * MS_PER_DAY) },
      where: { referenceId: { in: [schoolId, world.townId] } },
    });

    await tendClosedSchool({ schoolId });
    const later = new Date(Date.now() + 15 * MS_PER_DAY);

    await expect(deleteClosedSchool(schoolId, { now: later })).resolves.toBe("stays");

    const left = await readEverything(schoolId);

    expect(left).toContain("HELDWORD");
    expect(left).toContain("TEACHERWORD");
    expect(left).toContain("CLASSWORD");
    expect(left).not.toContain("OTHERFAMILY");
    expect(left).not.toContain("FREEWORD");
    expect(left).not.toContain("Noah Reyes");
  });

  it("aren't deleted from a school that came back in its last days", async () => {
    const { schoolId } = world.home;
    const mine = { where: { referenceId: { in: [schoolId, world.townId] } } };

    await prisma.subscription.updateMany({
      ...mine,
      data: { periodEnd: new Date(Date.now() - 121 * MS_PER_DAY) },
    });

    await tendClosedSchool({ schoolId });

    await prisma.subscription.updateMany({
      ...mine,
      data: { periodEnd: new Date(Date.now() + 300 * MS_PER_DAY) },
    });

    const later = new Date(Date.now() + 15 * MS_PER_DAY);

    await expect(tendClosedSchool({ now: later, schoolId })).resolves.toStrictEqual({ is: "open" });

    await expect(
      prisma.schoolDue.count({ where: { kind: "deleteSchool", schoolId } }),
    ).resolves.toBe(0);
  });
});
