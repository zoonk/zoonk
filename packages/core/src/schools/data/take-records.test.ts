import { foundRow, tables } from "@zoonk/db";
import { closedSchoolModels } from "@zoonk/db/school-models";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeAll, describe, expect, it } from "vitest";
import { keepBlobStoreInMemory } from "../../_test-utils/blob-uploads";
import { addAnswers } from "../_test-utils/add-answers";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { seal } from "../access/seal";
import { workInSchool } from "../access/work-in-school";
import { describeFiles } from "./describe-tables";
import { NOT_RECORDS, RECORD_TABLES } from "./record-tables";
import { type Records, takeRecords } from "./take-records";

const DAY = new Date("2026-09-08");

const toPart = (value: number, { id, title }: { id: string; title: string }) => ({
  assignmentId: null,
  cell: { from: null, isAsked: false, isTyped: false, state: "given", value },
  columnId: id,
  enrollmentId: "",
  kind: "byHand",
  title,
  weight: 1,
});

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
  let skill: Awaited<ReturnType<typeof skillFixture>>;
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();
    skill = await skillFixture();
    keepBlobStoreInMemory();
    const { classId, classSubjectId, enrollmentId, personId, schoolId } = world.home;

    await workInSchool(schoolId, async ({ db }) => {
      await db.insert(tables.personNotes).values(
        [
          { familySees: true, words: seal("Helped a friend read") },
          { familySees: false, words: seal("Cried after lunch") },
        ].map((note) => ({
          ...note,
          area: "notes" as const,
          happenedOn: DAY,
          kind: "helped",
          personId,
        })),
      );

      await addAnswers(db, {
        answers: "R",
        classId,
        classSubjectId,
        enrollmentId,
        personId,
        skillId: skill.id,
      });

      await db.insert(tables.concerns).values({ personId, seen: {}, why: "askedForPerson" });

      await db
        .insert(tables.schoolMessages)
        .values({ aboutId: personId, language: "en", senderId: personId, words: "Only for you" });

      const ofClass = { classId, classSubjectId };

      const columns = await db
        .insert(tables.markColumns)
        .values(
          ["1", "2", "3"].map((termKey) => ({
            ...ofClass,
            key: `quiz-${termKey}`,
            termKey,
            title: `Quiz ${termKey}`,
          })),
        )
        .returning();

      await db
        .insert(tables.marks)
        .values(columns.map(({ id }) => ({ classId, columnId: id, enrollmentId, number: 88 })));

      const homework = foundRow(
        await db
          .insert(tables.markColumns)
          .values({ ...ofClass, key: "homework:1", termKey: "1", title: "Homework" })
          .returning(),
      );

      // Closed with a homework mark nobody typed, which has no row of its own.
      const calculated = {
        gradeKey: "6",
        parts: [...columns.slice(0, 1).map((quiz) => toPart(88, quiz)), toPart(80, homework)].map(
          (part) => ({ ...part, enrollmentId }),
        ),
        value: 84,
      };

      // The first is out, the second comes out tomorrow, and nobody shared the third.
      await db.insert(tables.termResults).values(
        [
          { calculated, familySeesAt: new Date(Date.now() - MS_PER_DAY), termKey: "1" },
          { calculated, familySeesAt: new Date(Date.now() + MS_PER_DAY), termKey: "2" },
        ].map((result) => ({ ...result, ...ofClass, closedAt: DAY, enrollmentId })),
      );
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

    expect(records.takenOn).toBe(getIsoDay({ now: new Date(), timeZone: "America/Chicago" }));

    const [students, dataTables] = [await readAll(records.students), await readAll(records.tables)];

    expect(students.map(({ name }) => name).toSorted()).toStrictEqual([
      "Ava Moss",
      "Ben Ito",
      "Noah Reyes",
    ]);

    const written = JSON.stringify(dataTables);

    for (const words of ["Cried after lunch", "Only for you", "askedForPerson", "Ava Moss"]) {
      expect(written).toContain(words);
    }

    // An id says nothing to whoever opens the answers.
    expect(dataTables.at(-1)?.rows).toContainEqual([skill.id, skill.name, ""]);

    // What the guide says of each file is what's in it, column by column.
    const guide = new Map(
      describeFiles().map(({ columns, name }) => [name, columns.map((column) => column.name)]),
    );

    for (const { header, name } of dataTables) {
      expect(header.toSorted()).toStrictEqual(guide.get(name)?.toSorted());
    }

    // Nothing of the school that has nothing to do with this one.
    expect(written).not.toContain(world.stranger.schoolId);

    const row = await workInSchool(schoolId, ({ db }) =>
      db.query.schoolHistories.findFirst({ where: { capability: "takeSchoolRecords" } }),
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
        years: [
          {
            marks: [
              { title: "Quiz 1", value: "88 B" },
              { title: "Homework", value: "80 B" },
            ],
            results: [{ subject: "Mathematics", term: "Semester 1", value: "84 B" }],
          },
        ],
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
