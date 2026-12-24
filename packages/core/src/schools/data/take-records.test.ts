import { list } from "@vercel/blob";
import { closedSchoolModels } from "@zoonk/db/school-models";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { keepPrivateBlobsInMemory } from "../../_test-utils/blob-uploads";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { seal } from "../access/seal";
import { workInSchool } from "../access/work-in-school";
import { NOT_RECORDS, RECORD_TABLES } from "./record-tables";
import { type Records, takeRecords } from "./take-records";

const DAY = new Date("2026-09-08");

async function readAll<T>(rows: AsyncIterable<T> | null): Promise<T[]> {
  return rows ? Array.fromAsync(rows) : [];
}

async function open(take: () => ReturnType<typeof takeRecords>): Promise<Records> {
  const answer = await take();

  if (answer.status !== "ready") {
    throw new Error(`The records weren't taken: ${answer.status}`);
  }

  return answer.data;
}

describe("taking a school's records out", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();
    keepPrivateBlobsInMemory();
    vi.mocked(list).mockResolvedValue({ blobs: [], hasMore: false });
    const { classId, classSubjectId, enrollmentId, personId, schoolId } = world.home;

    await workInSchool(schoolId, async ({ db }) => {
      await db.personNote.createMany({
        data: [
          { familySees: true, words: seal("Helped a friend read") },
          { familySees: false, words: seal("Cried after lunch") },
        ].map((note) => ({ ...note, area: "notes", happenedOn: DAY, kind: "helped", personId })),
      });

      await db.concern.create({ data: { personId, seen: {}, why: "askedForPerson" } });

      await db.schoolMessage.create({
        data: { aboutId: personId, language: "en", senderId: personId, words: "Only for you" },
      });

      const ofClass = { classId, classSubjectId };

      const columns = await db.markColumn.createManyAndReturn({
        data: ["1", "2", "3"].map((termKey) => ({
          ...ofClass,
          key: `quiz-${termKey}`,
          termKey,
          title: `Quiz ${termKey}`,
        })),
      });

      await db.mark.createMany({
        data: columns.map(({ id }) => ({ classId, columnId: id, enrollmentId, number: 88 })),
      });

      // The first is out, the second comes out tomorrow, and nobody shared the third.
      await db.termResult.createMany({
        data: [
          { familySeesAt: new Date(Date.now() - MS_PER_DAY), termKey: "1" },
          { familySeesAt: new Date(Date.now() + MS_PER_DAY), termKey: "2" },
        ].map((result) => ({ ...result, ...ofClass, enrollmentId })),
      });
    });
  });

  it("knows every table a school's records are in", () => {
    const known = new Set<string>([...RECORD_TABLES, ...NOT_RECORDS]);
    const missing = closedSchoolModels.map(({ table }) => table).filter((name) => !known.has(name));

    expect(missing).toStrictEqual([]);
  });

  it("holds everything, what few may open too, in words anyone can read, and says so in the history", async () => {
    const { schoolId } = world.home;

    const records = await open(() =>
      world.as("office", () => takeRecords({ language: "en", whose: { schoolId } })),
    );

    const [students, tables] = [await readAll(records.students), await readAll(records.tables)];

    expect(students.map(({ name }) => name)).toStrictEqual(
      expect.arrayContaining(["Ava Moss", "Ben Ito", "Noah Reyes"]),
    );

    const written = JSON.stringify(tables);

    for (const words of ["Cried after lunch", "Only for you", "askedForPerson", "Ava Moss"]) {
      expect(written).toContain(words);
    }

    // Nothing of the school that has nothing to do with this one.
    expect(written).not.toContain(world.stranger.schoolId);

    const row = await workInSchool(schoolId, ({ db }) =>
      db.schoolHistory.findFirst({ where: { capability: "takeSchoolRecords" } }),
    );

    expect(row).toMatchObject({ actorRole: "office" });
    expect(JSON.stringify(row?.after)).toContain("school_messages");
  });

  it("gives a family its child's records, and only what it may read here", async () => {
    const { personId } = world.home;

    const records = await open(() =>
      world.as("office", () => takeRecords({ language: "en", whose: { personId } })),
    );

    const students = await readAll(records.students);

    expect(records).toMatchObject({ files: null, tables: null });

    expect(students).toMatchObject([
      {
        adults: [],
        name: "Ava Moss",
        notes: [{ words: "Helped a friend read" }],
        years: [{ marks: [{ title: "Quiz 1" }] }],
      },
    ]);
  });

  it("isn't there for whoever can't export", async () => {
    const { personId, schoolId } = world.home;

    const answers = [
      await world.as("homeroom", () => takeRecords({ language: "en", whose: { personId } })),
      await world.as("counselor", () => takeRecords({ language: "en", whose: { schoolId } })),
    ];

    expect(answers).toMatchObject([{ status: "notFound" }, { status: "notFound" }]);
  });
});
