import { randomUUID } from "node:crypto";
import { put } from "@vercel/blob";
import { type SchoolDue, db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { closedSchoolModels } from "@zoonk/db/school-models";
import { withTestDatabaseOwner } from "@zoonk/db/test-database";
import { sendEmail } from "@zoonk/mailer";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { keepBlobStoreInMemory, storedAt } from "../../_test-utils/blob-uploads";
import { endPlan } from "../_test-utils/plan-end";
import { type SchoolWorld, type WorldPlace, makeSchoolWorld } from "../_test-utils/school-world";
import { startCase } from "../absences/hold-absence";
import { type SchoolsDb } from "../access/in-schools";
import { changeSchool } from "../access/run-school-capability";
import { readSchoolFacts } from "../access/school-facts";
import { seal, unseal } from "../access/seal";
import { workInSchool } from "../access/work-in-school";
import { isSealed } from "../history/shown-changes";
import { sealContent } from "../imports/import-content";
import { toNumberFields } from "../people/person-fields";
import { readSkillLevels } from "../skills/read-skill-levels";
import { sealWords } from "../work/own-words";
import { deleteAsOwner } from "./as-owner";
import { CHILD_RECORDS } from "./child-records";
import { deleteClosedSchool, tendClosedSchool } from "./delete-closed-school";
import { readDeletions } from "./deletion-log";
import { deleteAboutChild, forgetChild, forgetChildRecords } from "./forget-child";
import { forgetOldHistory } from "./forget-history";
import { forgetOldRecords } from "./forget-old-records";
import { holdRecords } from "./hold-records";
import { readTables } from "./read-tables";
import { repeatDeletions } from "./repeat-deletions";

const DAY = new Date("2026-09-08");
/** Long after the world's school year, by every kind's time. */
const YEARS_LATER = new Date("2031-01-15");
const PDF = { bytes: new TextEncoder().encode("%PDF-1.7"), contentType: "application/pdf" };

/** What the student called it. */
const BUDDY = "Pip of the moon";

type NewMessage = typeof tables.schoolMessages.$inferInsert & {
  copies: Omit<typeof tables.messageDeliveries.$inferInsert, "messageId">[];
};

/** A message and everyone's copy of it, by who got each. */
async function send(database: SchoolsDb, { copies, ...message }: NewMessage) {
  const { id } = await database
    .insert(tables.schoolMessages)
    .values(message)
    .returning()
    .then(foundRow);

  const rows = await database
    .insert(tables.messageDeliveries)
    .values(copies.map((copy) => ({ ...copy, messageId: id })))
    .returning();

  return { deliveries: rows, id };
}

/** Everything somebody may write about a student, each with a word found nowhere else. */
async function writeLife(
  { classId, classSubjectId, enrollmentId, personId, schoolId }: WorldPlace,
  word: string,
): Promise<string[]> {
  return workInSchool(schoolId, async ({ db: database }) => {
    const ofClass = { classId, classSubjectId };
    const workFile = `schools/${schoolId}/work/${randomUUID()}.pdf`;
    const answerFile = `schools/${schoolId}/messages/${randomUUID()}/paper.pdf`;

    await database
      .update(tables.schoolPeople)
      .set({ buddyKind: "otto", buddyName: BUDDY, homeAddress: seal(word), wantsSigning: true })
      .where(eq(tables.schoolPeople.id, personId));

    await database
      .insert(tables.personNotes)
      .values({ area: "health", happenedOn: DAY, kind: "condition", personId, words: seal(word) });

    await database
      .insert(tables.concerns)
      .values({ personId, seen: { said: word }, why: "askedForPerson" });

    await send(database, {
      aboutId: personId,
      copies: [{ answer: { choice: "file", papers: [answerFile], words: seal(word) }, personId }],
      createdAt: DAY,
      language: "en",
      words: word,
    });

    const assignment = foundRow(
      await database
        .insert(tables.assignments)
        .values({ ...ofClass, kind: "test" })
        .returning(),
    );

    const work = foundRow(
      await database
        .insert(tables.works)
        .values({
          assignmentId: assignment.id,
          classId,
          decision: {
            again: false,
            byId: personId,
            points: [{ id: assignment.id, level: 3, reason: word, span: null }],
          },
          enrollmentId,
          fileUrls: [workFile],
          personId,
          reply: word,
          words: sealWords([word]),
        })
        .returning(),
    );

    await database
      .insert(tables.workAnswers)
      .values({
        answer: {
          durationMs: 9000,
          explanation: word,
          given: { text: word },
          picked: word,
          score: null,
          usedHelp: true,
        },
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
      });

    const column = foundRow(
      await database
        .insert(tables.markColumns)
        .values({ ...ofClass, key: assignment.id, termKey: "1", title: "Quiz" })
        .returning(),
    );

    await database
      .insert(tables.marks)
      .values({ classId, columnId: column.id, enrollmentId, number: 88 });

    const said = { said: "sick", words: seal(word) };
    // A family's own phone, and an adult it asked for, are written where the school's proof of the child is.
    const people = { address: word, asked: "add", name: word };

    await database
      .insert(tables.schoolHistories)
      .values(
        Object.entries({ attendance: said, health: said, messages: said, people, work: said }).map(
          ([area, after]) => ({
            action: "change" as const,
            actorName: "Paula",
            actorRole: "principal",
            after,
            area,
            capability: "x",
            createdAt: DAY,
            personId,
            targetId: personId,
          }),
        ),
      );

    return [workFile, answerFile];
  }).then((files) => files ?? []);
}

/** The rest of what's here about a student and their family: `word` is in every table that forgets them. */
async function writeFamily(world: SchoolWorld, word: string) {
  const { enrollmentId, classId, classSubjectId, personId, schoolId } = world.home;
  const courseId = randomUUID();
  const skillId = randomUUID();
  const about = { childIds: [personId] };
  const file = `schools/${schoolId}/messages/${randomUUID()}/signed.pdf`;

  const replaced = await workInSchool(schoolId, async ({ db: database }) => {
    const { adultId } = foundRow(
      await database.query.guardians.findFirst({ where: { childId: personId, maySee: true } }),
    );

    const [benId = ""] = world.others.classmate.ids;
    const teacherId = world.staffId("homeroom");

    const ofBen = foundRow(
      await database
        .insert(tables.schoolPeople)
        .values({ givenName: "Pat", searchName: "pat" })
        .returning(),
    );

    await database
      .insert(tables.guardians)
      .values({ adultId: ofBen.id, childId: benId, relation: "mother" });

    await database
      .update(tables.schoolPeople)
      .set({ familyName: word })
      .where(eq(tables.schoolPeople.id, adultId));

    await database
      .update(tables.guardians)
      .set({ relation: word })
      .where(eq(tables.guardians.childId, personId));

    await database
      .insert(tables.contacts)
      .values(
        [adultId, personId].map((id) => ({
          address: word,
          channel: "call" as const,
          personId: id,
        })),
      );

    await database.insert(tables.studentCourses).values({ courseId, personId });

    await database
      .insert(tables.studentWords)
      .values({ language: "es", personId, text: word, wordId: randomUUID() });

    await database.insert(tables.studentEmails).values({ address: word, personId });

    await database
      .insert(tables.absences)
      .values({
        day: DAY,
        personId,
        ...startCase([
          { at: DAY, choice: "sick", personId: adultId, step: "answered", words: seal(word) },
        ]),
      });

    // The first test somebody took alone when they joined, called after them.
    await database
      .insert(tables.assignments)
      .values({
        classId,
        classSubjectId,
        enrollmentIds: [enrollmentId],
        kind: "test",
        rules: { isFirst: true },
        title: word,
      });

    await database
      .insert(tables.meetingSlots)
      .values({
        childId: personId,
        endsAt: DAY,
        how: "video",
        place: word,
        startsAt: DAY,
        teacherId,
      });

    await database
      .insert(tables.recordHolds)
      .values({ askedBy: "A court", endedAt: DAY, personId, until: DAY, why: word });

    await database
      .insert(tables.schoolConsents)
      .values({
        answer: true,
        answeredAt: DAY,
        answeredBy: word,
        personId,
        proof: {},
        purpose: "x",
      });

    await database
      .insert(tables.schoolRoles)
      .values({ personId: teacherId, reach: "student", role: word, studentId: personId });

    await database
      .insert(tables.termResults)
      .values({ classId, classSubjectId, commentDraft: word, enrollmentId, termKey: "1" });

    const answer = { at: DAY.toISOString(), choice: 0, enrollmentId, id: skillId, via: "tap" };

    const late = {
      saveRoom: {
        asked: [{ answers: [answer], hands: null, questionId: randomUUID() }],
        by: teacherId,
        classSubjectId,
        day: "2026-01-05",
        roomId: randomUUID(),
        sealed: "",
        teams: [[enrollmentId]],
      },
      saveSheet: {
        answers: [{ choice: 0, id: skillId, questionId: randomUUID() }],
        assignmentId: randomUUID(),
        at: DAY.toISOString(),
        by: teacherId,
        enrollmentId,
        sheet: 1,
      },
    };

    await database
      .insert(tables.schoolReceipts)
      .values(
        Object.entries(late).map(([capability, sent]) => ({
          asked: seal(JSON.stringify({ sent })),
          capability,
          digest: "x",
          key: randomUUID(),
          outcome: "held" as const,
          personId: teacherId,
        })),
      );

    // The office started another list and never finished it.
    await database.insert(tables.schoolImports).values([
      {
        content: sealContent({
          answers: { classes: {}, rows: { "0.1": { name: word } }, samePerson: {} },
          chosen: {},
          filled: [personId, benId].map((id) => ({
            homeAddress: id === personId ? word : "BENLINE",
            id,
          })),
          leftOut: [],
          sheets: [
            {
              name: null,
              rows: [
                ["Moss, Ava", word, "Hana Katz"],
                ["Ito, Ben", "BENLINE"],
              ],
            },
          ],
        }),
        fileName: "6A.csv",
      },
      { content: "", fileName: "7B.csv" },
    ]);

    // To the whole class: each family answers its own copy, and Ben's writes back.
    const { deliveries, id: threadId } = await send(database, {
      copies: [
        {
          ...about,
          answer: { choice: "file", papers: [file], words: seal(word) },
          personId: adultId,
        },
        { answer: { choice: "BENTAP", words: null }, childIds: [benId], personId: ofBen.id },
      ],
      language: "en",
      senderId: teacherId,
      words: "CLASSWORD",
    });

    const copyId = deliveries.find((copy) => copy.personId === adultId)?.id ?? "";

    const reply = { fromFamily: true, language: "en", threadId };

    await database.insert(tables.schoolMessages).values([
      { ...reply, aboutId: personId, senderId: adultId, words: word },
      { ...reply, aboutId: benId, senderId: ofBen.id, words: "BENWORD" },
    ]);

    // A talk about both of somebody's children, found by whichever came first.
    await send(database, {
      aboutId: personId,
      copies: [{ childIds: [personId, benId], personId: ofBen.id }],
      language: "en",
      senderId: teacherId,
      words: "BOTHWORD",
    });

    await database
      .insert(tables.schoolHistories)
      .values({
        action: "change",
        actorName: "Maya",
        actorRole: "family",
        after: { words: seal(word) },
        area: "messages",
        capability: "answerMessage",
        targetId: copyId,
      });

    return `schools/${schoolId}/messages/${copyId}/replaced.pdf`;
  });

  return { courseId, files: [file, replaced ?? ""], skillId };
}

/** Every table that says any of these, with what's sealed opened. */
async function listTablesSaying(schoolId: string, words: readonly string[]): Promise<string[]> {
  return deleteAsOwner(async (database) => {
    const found: string[] = [];

    for (const { table } of closedSchoolModels) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const { rows } = await database.execute<{ row: unknown }>(sql`
        SELECT to_jsonb(one) AS row FROM ${sql.identifier(table)} AS one
        WHERE school_id = ${schoolId}::uuid`);

      const text = JSON.stringify(rows, (_key, value: unknown) =>
        typeof value === "string" && isSealed(value) ? unseal(value) : value,
      );

      found.push(...(words.some((word) => text.includes(word)) ? [table] : []));
    }

    return found.toSorted();
  });
}

/** All a school has, opened as its download opens it. */
async function readEverything(schoolId: string): Promise<string> {
  return JSON.stringify(await Array.fromAsync(readTables(schoolId)));
}

/** Every row of every table in the database, whoever owns it, that has these words anywhere. */
function findInDatabase(words: string): Promise<string[]> {
  return withTestDatabaseOwner(async (client) => {
    const { rows } = await client.query<{ name: string }>(
      "SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public'",
    );

    const found: string[] = [];

    for (const { name } of rows) {
      // oxlint-disable-next-line no-await-in-loop -- One owner connection scans the disposable database.
      const result = await client.query(
        `SELECT 1 FROM public.${client.escapeIdentifier(name)} AS row WHERE row::text LIKE $1 LIMIT 1`,
        [`%${words}%`],
      );

      if (result.rowCount) {
        found.push(name);
      }
    }

    return found;
  });
}

describe("records whose time is over", () => {
  let world: SchoolWorld;
  let blobs: ReturnType<typeof keepBlobStoreInMemory>;

  const hold = (personId: string) => ({
    askedBy: "The county court",
    personId,
    schoolId: world.home.schoolId,
    until: "2031-06-30",
    why: "An open case",
  });

  beforeEach(async () => {
    blobs = keepBlobStoreInMemory();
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

    const everything = await readEverything(schoolId);

    expect(everything).toContain("ZEBRAVOX");
    // The school's own file says no more of a student's choices than its screens.
    expect(everything).not.toContain(BUDDY);
    expect(blobs.size).toBe(2);

    await forgetOldRecords({ now: YEARS_LATER, schoolId });

    const left = await readEverything(schoolId);

    expect(left).not.toContain("ZEBRAVOX");
    expect(blobs.size).toBe(0);

    // How the test went and the mark are the grade.
    await workInSchool(schoolId, async ({ db: database }) => {
      await expect(database.$count(tables.marks, eq(tables.marks.number, 88))).resolves.toBe(1);

      await expect(database.query.workAnswers.findMany()).resolves.toMatchObject([
        { points: 2, verdict: "right" },
      ]);

      // A US school's law keeps who opened what, without what it said. Why a child was away is attendance.
      await expect(
        database.query.schoolHistories.findMany({
          columns: { after: true, area: true },
          orderBy: { area: "asc" },
          where: { capability: "x" },
        }),
      ).resolves.toStrictEqual([
        { after: { said: "sick" }, area: "attendance" },
        { after: null, area: "health" },
        { after: null, area: "messages" },
        { after: { asked: "add" }, area: "people" },
        { after: null, area: "work" },
      ]);
    });
  });

  it("go from the history with the work they're about, whenever they were written", async () => {
    const { classId, personId, schoolId } = world.home;
    const sooner = { after: { words: "Good" }, createdAt: DAY };
    const afterTheYear = { after: { words: "Better" }, createdAt: new Date("2027-08-15") };

    await workInSchool(schoolId, ({ db: database }) =>
      database
        .insert(tables.schoolHistories)
        .values(
          [sooner, afterTheYear].map((one) => ({
            ...one,
            action: "change" as const,
            actorName: "Hana",
            actorRole: "teacher",
            area: "work",
            capability: "x",
            classId,
            personId,
            targetId: personId,
          })),
        ),
    );

    const listSaid = () =>
      workInSchool(schoolId, async ({ db: database }) => {
        const rows = await database.query.schoolHistories.findMany({
          orderBy: { createdAt: "asc" },
          where: { capability: "x" },
        });

        return rows.map(({ after }) => after);
      });

    // The class's year ends in the spring of 2027, and work stays for a year more.
    await forgetOldRecords({ now: new Date("2028-02-01"), schoolId });

    await expect(listSaid()).resolves.toStrictEqual([sooner.after, afterTheYear.after]);

    await forgetOldRecords({ now: new Date("2028-07-15"), schoolId });

    await expect(listSaid()).resolves.toStrictEqual([null, null]);
  });

  it("keep an old message whole while what its family sent isn't old", async () => {
    const { personId, schoolId } = world.home;

    await workInSchool(schoolId, async ({ db: database }) => {
      const old = { aboutId: personId, createdAt: DAY, language: "en" };
      const updatedAt = new Date("2030-12-01");
      const answer = { choice: "yes", words: null };
      const answered = { answer, answeredAt: updatedAt, personId, updatedAt };
      // Another page leaves the hour they answered.
      const withPage = { ...answered, answeredAt: DAY };

      await send(database, { ...old, copies: [answered], words: "ANSWEREDLATE" });
      await send(database, { ...old, copies: [withPage], words: "ANOTHERPAGE" });
      await send(database, { ...old, copies: [{ personId }], words: "NEVERANSWERED" });
    });

    await forgetOldRecords({ now: YEARS_LATER, schoolId });

    const left = await readEverything(schoolId);

    expect(left).toContain("ANSWEREDLATE");
    expect(left).toContain("ANOTHERPAGE");
    expect(left).not.toContain("NEVERANSWERED");
  });

  it("leave what a student knows as it was", async () => {
    const { personId, schoolId } = world.home;
    const { id: skillId } = await skillFixture();
    keepFiles(await writeLife(world.home, "ZEBRAVOX"));

    await workInSchool(schoolId, async ({ db: database }) => {
      await database
        .update(tables.workAnswers)
        .set({ skillId })
        .where(eq(tables.workAnswers.personId, personId));

      // A test somebody is still taking says nothing of what they know.
      await database
        .update(tables.works)
        .set({ state: "finished" })
        .where(eq(tables.works.personId, personId));
    });

    const readLevels = () =>
      workInSchool(schoolId, ({ db: database, school }) =>
        readSkillLevels({
          db: database,
          now: YEARS_LATER,
          personIds: [personId],
          school,
          teaches: true,
        }),
      );

    const before = await readLevels();

    expect(before).toHaveLength(1);

    await forgetOldRecords({ now: YEARS_LATER, schoolId });

    await expect(readEverything(schoolId)).resolves.not.toContain("ZEBRAVOX");
    await expect(readLevels()).resolves.toStrictEqual(before);
  });

  it("stay while a hold names them, for that student alone", async () => {
    const { schoolId } = world.home;
    keepFiles(await writeLife(world.home, "HELDWORD"));
    keepFiles(await writeLife(world.homeElsewhere, "FREEWORD"));

    await expect(
      world.as("principal", () => changeSchool(holdRecords, hold(world.home.personId))),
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

  it("stay where a class's own history says how somebody held was", async () => {
    const { classId, enrollmentId, personId, schoolId } = world.home;
    const somebodyElse = randomUUID();

    await workInSchool(schoolId, ({ db: database }) =>
      database
        .insert(tables.schoolHistories)
        .values(
          [enrollmentId, personId, somebodyElse].map((id) => ({
            action: "change" as const,
            actorName: "Paula",
            actorRole: "teacher",
            after: { marks: { [id]: "unexcused" } },
            area: "attendance",
            capability: "x",
            classId,
            createdAt: new Date("2025-06-01"),
            targetId: classId,
          })),
        ),
    );

    await expect(
      world.as("principal", () => changeSchool(holdRecords, hold(personId))),
    ).resolves.toMatchObject({ status: "ready" });

    // A school in the US keeps its history for as long as it's one, so the cut is given here.
    await forgetOldHistory({ before: DAY, now: YEARS_LATER, schoolId });

    await expect(
      workInSchool(schoolId, ({ db: database }) =>
        database.query.schoolHistories.findMany({
          columns: { after: true },
          orderBy: { id: "asc" },
          where: { targetId: classId },
        }),
      ),
    ).resolves.toStrictEqual(
      [enrollmentId, personId].map((id) => ({ after: { marks: { [id]: "unexcused" } } })),
    );
  });

  it("stay where a family answered a whole class about somebody held", async () => {
    const { personId, schoolId } = world.home;
    const [somebodyElse = ""] = world.others.classmate.ids;

    const copies = await workInSchool(schoolId, async ({ db: database }) => {
      const { deliveries } = await send(database, {
        copies: [
          { childIds: [personId], personId: world.staffId("homeroom") },
          { childIds: [somebodyElse], personId: world.staffId("principal") },
        ],
        createdAt: DAY,
        language: "en",
        words: "Can they come?",
      });

      // Each changed its mind, so what it said first is only here.
      await database
        .insert(tables.schoolHistories)
        .values(
          deliveries.map(({ id }) => ({
            action: "change" as const,
            actorName: "Maya",
            actorRole: "family",
            after: { choice: "no", words: null },
            area: "messages",
            before: { choice: "yes", words: null },
            capability: "answerMessage",
            createdAt: DAY,
            targetId: id,
          })),
        );

      return deliveries;
    });

    await expect(
      world.as("principal", () => changeSchool(holdRecords, hold(personId))),
    ).resolves.toMatchObject({ status: "ready" });

    await forgetOldRecords({ now: YEARS_LATER, schoolId });
    await forgetOldHistory({ before: YEARS_LATER, now: YEARS_LATER, schoolId });

    await expect(
      workInSchool(schoolId, ({ db: database }) =>
        database.query.schoolHistories.findMany({
          columns: { before: true, targetId: true },
          where: { capability: "answerMessage" },
        }),
      ),
    ).resolves.toStrictEqual([
      {
        before: { choice: "yes", words: null },
        targetId: copies?.find(({ childIds }) => childIds.includes(personId))?.id,
      },
    ]);
  });

  it("are forgotten when a family asks, once the child left, and again on a restored backup", async () => {
    const { enrollmentId, personId, schoolId } = world.home;
    keepFiles(await writeLife(world.home, "CHILDWORD"));
    const { courseId, files, skillId } = await writeFamily(world, "CHILDWORD");
    keepFiles(files);

    const readPath = () =>
      workInSchool(schoolId, ({ db: database }) =>
        database.query.assignments.findMany({
          columns: { enrollmentIds: true, path: true },
          where: { path: { isNotNull: true } },
        }),
      );

    await workInSchool(schoolId, ({ db: database }) =>
      database
        .insert(tables.assignments)
        .values({
          classId: world.home.classId,
          classSubjectId: world.home.classSubjectId,
          enrollmentIds: [enrollmentId],
          kind: "practice",
          path: { answerIds: [], goalSkillId: randomUUID(), id: randomUUID(), position: 0 },
        }),
    );

    const given = await readPath();

    const theirs = ["CHILDWORD", courseId, skillId];
    const ask = () => world.as("office", () => changeSchool(forgetChildRecords, { personId }));

    const leave = (endsOn: Date) =>
      workInSchool(schoolId, ({ db: database }) =>
        database
          .update(tables.enrollments)
          .set({ endsOn, whyEnded: "left" })
          .where(eq(tables.enrollments.id, enrollmentId))
          .returning()
          .then(foundRow),
      );

    await expect(ask()).resolves.toMatchObject({ reason: "stillHere", status: "refused" });

    // Their last day is written down and hasn't come.
    await leave(new Date(Date.now() + 10 * MS_PER_DAY));

    await expect(ask()).resolves.toMatchObject({ reason: "stillHere", status: "refused" });

    await leave(DAY);

    await expect(ask()).resolves.toMatchObject({ status: "ready" });

    await expect(listTablesSaying(schoolId, theirs)).resolves.toStrictEqual(
      Object.entries(CHILD_RECORDS)
        .filter(([, place]) => place !== "nobodys" && place !== "stays")
        .map(([table]) => table)
        .toSorted(),
    );

    // Someone asks to keep them once they're on their way out, and a backup is made at that very moment.
    const store = vi.mocked(put).getMockImplementation();
    const due: SchoolDue[] = [];

    vi.mocked(put).mockImplementationOnce(async (pathname, ...file) => {
      due.push(
        ...(await db.query.schoolDues.findMany({ where: { kind: "forgetChild", schoolId } })),
      );

      await expect(
        world.as("principal", () => changeSchool(holdRecords, hold(world.homeElsewhere.personId))),
      ).resolves.toMatchObject({ reason: "beingDeleted", status: "refused" });

      return store ? store(pathname, ...file) : storedAt({ pathname, url: pathname });
    });

    await forgetChild({ personId, schoolId });

    const madeAt = new Date();

    expect(due).toHaveLength(1);

    await expect(listTablesSaying(schoolId, theirs)).resolves.toStrictEqual([]);

    await expect(listTablesSaying(schoolId, ["BENLINE"])).resolves.toStrictEqual([
      "school_imports",
    ]);

    await expect(
      workInSchool(schoolId, ({ db: database }) =>
        database.$count(
          tables.schoolPeople,
          matching.schoolPeople({ OR: [{ buddyName: BUDDY }, { wantsSigning: true }] }),
        ),
      ),
    ).resolves.toBe(0);

    expect([...blobs.keys()].filter((path) => path.startsWith("schools/"))).toStrictEqual([]);

    // It has ids and no words, and with nobody named it would be the whole class's.
    await expect(readPath()).resolves.toStrictEqual(given);

    const left = await readEverything(schoolId);

    for (const words of ["Ava Moss", "CLASSWORD", "BENTAP", "BENWORD", "BOTHWORD"]) {
      expect(left).toContain(words);
    }

    // A copy of the database from the middle of it ends what had begun.
    await writeLife(world.home, "CHILDWORD");
    await db.insert(tables.schoolDues).values(due);
    await repeatDeletions({ madeAt });

    await expect(readEverything(schoolId)).resolves.not.toContain("CHILDWORD");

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

    await workInSchool(schoolId, ({ db: database }) =>
      database
        .update(tables.schoolPeople)
        .set({ familyName: surname, searchName: surname })
        .where(eq(tables.schoolPeople.id, world.home.personId))
        .returning()
        .then(foundRow),
    );

    const dataTables = await findInDatabase(surname);

    expect(dataTables).toStrictEqual(expect.arrayContaining(["school_people", "school_messages"]));

    await endPlan([schoolId, world.townId], 121);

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

    await expect(
      db.$count(tables.schools, eq(tables.schools.id, world.sibling.schoolId)),
    ).resolves.toBe(1);
  });

  it("of a held student stay whole when the rest of a closed school goes, with who wrote to them", async () => {
    const { personId, schoolId, sessionId } = world.home;

    const boardOf = (className: string) => `schools/${schoolId}/board/${className}.webp`;
    const theirs = [...(await writeLife(world.home, "HELDWORD")), boardOf("6A")];
    const paper = () => `schools/${schoolId}/messages/${randomUUID()}/paper.pdf`;
    const [otherPaper, earlierPaper] = [paper(), paper()];
    theirs.push(earlierPaper);
    keepFiles([...theirs, otherPaper, boardOf("7B")]);
    keepFiles(await writeLife(world.homeElsewhere, "FREEWORD"));
    const teacherId = world.staffId("homeroom");

    await workInSchool(schoolId, async ({ db: database }) => {
      for (const [id, photo] of [
        [sessionId, boardOf("6A")],
        [world.homeElsewhere.sessionId, boardOf("7B")],
      ] as const) {
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        await database
          .update(tables.classSessions)
          .set({ photoUrls: [photo] })
          .where(eq(tables.classSessions.id, id))
          .returning()
          .then(foundRow);
      }

      // The first test another student took alone when they joined, called after them.
      const { classId, classSubjectId, enrollmentId } = world.homeElsewhere;

      await database
        .insert(tables.assignments)
        .values({
          classId,
          classSubjectId,
          enrollmentIds: [enrollmentId],
          kind: "test",
          rules: { isFirst: true },
          title: "OTHERNAME",
        });

      await database
        .insert(tables.schoolMessages)
        .values({ aboutId: personId, language: "en", senderId: teacherId, words: "TEACHERWORD" });

      // Another child the held one's adult heard about, whose name alone that talk needs.
      const guardian = await database.query.guardians
        .findFirst({ where: { childId: personId } })
        .then(foundRow);

      const cousin = await database
        .insert(tables.schoolPeople)
        .values({
          givenName: "Cousinname",
          homeAddress: seal("COUSINHOME"),
          searchName: "cousinname",
          ...toNumberFields([{ label: "ID", value: "COUSINNUMBER" }]),
        })
        .returning()
        .then(foundRow);

      await send(database, {
        aboutId: cousin.id,
        copies: [{ childIds: [cousin.id], personId: guardian.adultId }],
        language: "en",
        senderId: teacherId,
        words: "COUSINWORD",
      });

      // Somebody who went with the held child once.
      const earlier = await database
        .insert(tables.schoolPeople)
        .values({ givenName: "Earlier", searchName: "earlier" })
        .returning()
        .then(foundRow);

      // To the whole class: the held child's family, them, and another's.
      await send(database, {
        copies: [
          { childIds: [personId], personId },
          {
            answer: { choice: "EARLIERADULT", papers: [earlierPaper], words: null },
            childIds: [personId],
            personId: earlier.id,
          },
          {
            answer: { choice: "OTHERFAMILY", papers: [otherPaper], words: null },
            personId: world.homeElsewhere.personId,
          },
        ],
        language: "en",
        senderId: teacherId,
        words: "CLASSWORD",
      });

      await database
        .insert(tables.recordHolds)
        .values({ askedBy: "A court", personId, until: new Date("2099-01-01"), why: "A case" });
    });

    await endPlan([schoolId, world.townId], 121);

    await tendClosedSchool({ schoolId });
    const later = new Date(Date.now() + 15 * MS_PER_DAY);

    await expect(deleteClosedSchool(schoolId, { now: later })).resolves.toBe("stays");

    const left = await readEverything(schoolId);

    expect(left).toContain("HELDWORD");
    expect(left).toContain("TEACHERWORD");
    expect(left).toContain("CLASSWORD");
    expect(left).toContain("EARLIERADULT");
    expect(left).toContain("Cousinname");
    expect(left).not.toContain("COUSINHOME");
    expect(left).not.toContain("COUSINNUMBER");
    expect(left).not.toContain("OTHERFAMILY");
    expect(left).not.toContain("OTHERNAME");
    expect(left).not.toContain("FREEWORD");
    expect(left).not.toContain("Noah Reyes");

    expect(
      [...blobs.keys()].filter((path) => path.startsWith("schools/")).toSorted(),
    ).toStrictEqual(theirs.toSorted());
  });

  it("of a held student stay in every table when the rest of a closed school goes", async () => {
    const { enrollmentId, personId, schoolId } = world.home;
    keepFiles(await writeLife(world.home, "HELDWORD"));
    const { courseId, files } = await writeFamily(world, "HELDWORD");
    keepFiles(files);

    await world.as("principal", () => changeSchool(holdRecords, hold(personId)));
    await endPlan([schoolId, world.townId], 121);
    await tendClosedSchool({ schoolId });

    const theirs = ["HELDWORD", courseId, enrollmentId];
    const before = await listTablesSaying(schoolId, theirs);

    expect(before).toStrictEqual(
      expect.arrayContaining(["school_imports", "school_receipts", "works"]),
    );

    const later = new Date(Date.now() + 15 * MS_PER_DAY);

    await expect(deleteClosedSchool(schoolId, { now: later })).resolves.toBe("stays");
    await expect(listTablesSaying(schoolId, theirs)).resolves.toStrictEqual(before);
  });

  it("aren't deleted from a school whose next plan is agreed, and can be read until it starts", async () => {
    const { schoolId } = world.home;

    await endPlan([schoolId, world.townId], 121);

    await expect(tendClosedSchool({ schoolId })).resolves.toStrictEqual({ is: "told" });

    const later = new Date(Date.now() + 15 * MS_PER_DAY);

    await db
      .insert(tables.subscriptions)
      .values({
        periodEnd: new Date(Date.now() + 400 * MS_PER_DAY),
        periodStart: new Date(Date.now() + 40 * MS_PER_DAY),
        plan: "school",
        provider: "zoonk",
        referenceId: world.townId,
        status: "active",
      });

    await expect(deleteClosedSchool(schoolId, { now: later })).resolves.toBe("stays");

    await expect(readSchoolFacts(schoolId)).resolves.toMatchObject({ plan: { state: "readOnly" } });

    await expect(
      db.$count(tables.schoolDues, matching.schoolDues({ kind: "deleteSchool", schoolId })),
    ).resolves.toBe(0);
  });

  it("aren't deleted from a school that came back in its last days", async () => {
    const { schoolId } = world.home;

    await endPlan([schoolId, world.townId], 121);
    await tendClosedSchool({ schoolId });
    await endPlan([schoolId, world.townId], -300);

    const later = new Date(Date.now() + 15 * MS_PER_DAY);

    await expect(tendClosedSchool({ now: later, schoolId })).resolves.toStrictEqual({ is: "open" });

    await expect(
      db.$count(tables.schoolDues, matching.schoolDues({ kind: "deleteSchool", schoolId })),
    ).resolves.toBe(0);
  });
});
