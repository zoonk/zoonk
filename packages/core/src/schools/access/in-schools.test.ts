import { randomUUID } from "node:crypto";
import { db, eq, foundRow, sql, tables } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { observeDatabaseQueries } from "@zoonk/testing/statement-counter";
import { beforeAll, describe, expect, it } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { type SchoolsDb, inSchools } from "./in-schools";
import { readSchoolFacts } from "./school-facts";
import { changeSharedLibrary, readSharedLibrary } from "./shared-library";

async function open(schoolId: string) {
  const school = await readSchoolFacts(schoolId);

  if (!school) {
    throw new Error("The test's school is gone");
  }

  return school;
}

/** What PostgreSQL itself said, which Drizzle keeps as the cause. */
const saying = (words: RegExp) => ({ cause: { message: expect.stringMatching(words) } });

describe("a school's records", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();
  });

  const DENIED = saying(/permission denied/u);
  const OUTSIDE = saying(/row-level security policy/u);

  describe(inSchools, () => {
    it("is the only way in: a query that forgets it is refused, however it's written", async () => {
      const { schoolId } = world.home;

      await expect(db.query.schoolPeople.findMany()).rejects.toMatchObject(DENIED);

      await expect(
        db.$count(tables.schoolPeople, eq(tables.schoolPeople.schoolId, schoolId)),
      ).rejects.toMatchObject(DENIED);

      await expect(db.execute(sql`SELECT * FROM school_people`)).rejects.toMatchObject(DENIED);

      await expect(
        db.query.schools.findFirst({ where: { id: schoolId }, with: { people: true } }),
      ).rejects.toMatchObject(DENIED);

      await expect(
        db.query.users.findFirst({ where: { schoolLogins: { person: { givenName: "Marina" } } } }),
      ).rejects.toMatchObject(DENIED);

      await expect(
        db.insert(tables.schoolPeople).values({ givenName: "Eve", schoolId, searchName: "eve" }),
      ).rejects.toMatchObject(DENIED);
    });

    it("reads the named school alone, by a filter, an include, a relation or raw SQL", async () => {
      const { home, sibling, stranger } = world;

      const seen = await inSchools({ read: [home.schoolId] }, async (client) => ({
        all: await client.query.schoolPeople.findMany({ columns: { schoolId: true } }),
        asked: await client.query.schoolPeople.findMany({
          where: { id: { in: [stranger.personId, sibling.personId] } },
        }),
        injected: (
          await client.execute<{ school_id: string }>(sql`
        SELECT DISTINCT school_id FROM school_people WHERE school_id = ${stranger.schoolId}::uuid OR true`)
        ).rows,
        related: await client.query.schoolClasses.findMany({
          where: { enrollments: { person: { givenName: "Ava" } } },
          with: { enrollments: { with: { person: true } } },
        }),
      }));

      expect(new Set(seen.all.map(({ schoolId }) => schoolId))).toStrictEqual(
        new Set([home.schoolId]),
      );

      expect(seen.asked).toStrictEqual([]);
      expect(seen.injected).toStrictEqual([{ school_id: home.schoolId }]);
      expect(seen.related.map(({ id }) => id)).toStrictEqual([home.classId]);
    });

    it("opens, names its school and asks in one trip, in that order", async () => {
      const { overlaps } = await observeDatabaseQueries(() =>
        inSchools({ read: [world.home.schoolId] }, (client) => client.$count(tables.schoolPeople)),
      );

      expect(overlaps).toStrictEqual([
        expect.stringMatching(/^begin .+\nOVERLAPS\n\s*SELECT set_config\('app\.school_ids'/su),
        expect.stringMatching(
          /^\s*SELECT set_config\('app\.school_ids'.+\nOVERLAPS\nselect count/su,
        ),
      ]);
    });

    it("changes only the one school, even when another may be read", async () => {
      const { home, sibling } = world;
      const change = await open(home.schoolId);

      const result = await inSchools({ change, read: [sibling.schoolId] }, async (client) => ({
        made: foundRow(
          await client
            .insert(tables.schoolPeople)
            .values({ givenName: "Zoe", searchName: "zoe" })
            .returning(),
        ),
        moved: await client
          .update(tables.schoolPeople)
          .set({ calledName: "Taken" })
          .where(eq(tables.schoolPeople.id, sibling.personId)),
        removed: await client
          .delete(tables.enrollments)
          .where(eq(tables.enrollments.schoolId, sibling.schoolId)),
        visible: await client.$count(
          tables.schoolPeople,
          eq(tables.schoolPeople.id, sibling.personId),
        ),
      }));

      expect(result.made.schoolId).toBe(home.schoolId);

      expect([result.moved.rowCount, result.removed.rowCount, result.visible]).toStrictEqual([
        0, 0, 1,
      ]);
    });

    it("refuses a row for another school, a row moved to one and a parent from one", async () => {
      const { home, sibling } = world;
      const change = await open(home.schoolId);
      const reach = { change, read: [sibling.schoolId] };
      const person = { givenName: "Eve", searchName: "eve" };

      await expect(
        inSchools(reach, (client) =>
          client
            .insert(tables.schoolPeople)
            .values({ ...person, schoolId: sibling.schoolId })
            .returning()
            .then(foundRow),
        ),
      ).rejects.toMatchObject(OUTSIDE);

      await expect(
        inSchools(reach, (client) =>
          client
            .update(tables.schoolPeople)
            .set({ schoolId: sibling.schoolId })
            .where(eq(tables.schoolPeople.id, home.personId)),
        ),
      ).rejects.toMatchObject(OUTSIDE);

      await expect(
        inSchools(reach, (client) =>
          client
            .insert(tables.enrollments)
            .values({
              classId: sibling.classId,
              gradeKey: "6",
              kind: "extra",
              personId: home.personId,
              startsOn: new Date("2026-09-01"),
            })
            .returning()
            .then(foundRow),
        ),
      ).rejects.toMatchObject(saying(/foreign key/iu));

      // The class is this school's and the child isn't.
      await expect(
        inSchools(reach, (client) =>
          client
            .insert(tables.enrollments)
            .values({
              classId: home.classId,
              gradeKey: "6",
              kind: "extra",
              personId: sibling.personId,
              startsOn: new Date("2026-09-01"),
            }),
        ),
      ).rejects.toMatchObject(saying(/foreign key/iu));
    });

    it("never says itself that it's confirmed, or in a network, whose schools lend it their yes", async () => {
      const { practice, townId } = world;
      const change = await open(practice.schoolId);

      await Promise.all(
        [{ confirmedAt: new Date() }, { parentId: townId }].map((data) =>
          expect(
            inSchools({ change, read: [] }, (client) =>
              client
                .update(tables.schools)
                .set(data)
                .where(eq(tables.schools.id, practice.schoolId)),
            ),
          ).rejects.toMatchObject(DENIED),
        ),
      );
    });

    it("writes nothing when it was opened to read", async () => {
      await expect(
        inSchools({ read: [world.home.schoolId] }, (client) =>
          client.update(tables.schoolPeople).set({ calledName: "X" }),
        ),
      ).rejects.toMatchObject(saying(/read-only transaction/u));
    });

    it("reads nothing when its schools couldn't be named", async () => {
      const read = inSchools({ read: ["everyone"] }, (client) =>
        client.$count(tables.schoolPeople),
      );

      await expect(read).rejects.toMatchObject(saying(/invalid input syntax for type uuid/u));
    });

    it("opens no lesson, skill or account from inside", async () => {
      await expect(
        inSchools({ read: [world.home.schoolId] }, (client) =>
          client.execute(sql`SELECT id FROM users LIMIT 1`),
        ),
      ).rejects.toMatchObject(DENIED);
    });

    it("only adds to the history", async () => {
      const change = await open(world.home.schoolId);

      await expect(
        inSchools({ change, read: [] }, (client) => client.delete(tables.schoolHistories)),
      ).rejects.toMatchObject(DENIED);

      await expect(
        inSchools({ change, read: [] }, (client) =>
          client.update(tables.schoolHistories).set({ actorName: "Nobody" }),
        ),
      ).rejects.toMatchObject(DENIED);
    });

    it("gives the pooled connection back as it was, after a commit and after a failure", async () => {
      const change = await open(world.home.schoolId);
      const read = [change.id];

      // Nobody waits for a read's end, so what comes next on its connection is what could go wrong.
      await Promise.allSettled(
        Array.from({ length: 30 }, (_, index) =>
          inSchools(index % 3 === 0 ? { read } : { change, read: [] }, async (client) => {
            await client.$count(tables.schoolPeople);

            if (index % 2 === 0) {
              throw new Error("The write failed");
            }
          }),
        ),
      );

      const states = await Promise.all(
        Array.from({ length: 30 }, () =>
          db
            .execute<{ role: string; school: string | null }>(sql`
          SELECT current_user::text AS role, NULLIF(current_setting('app.school_ids', true), '') AS school`)
            .then(({ rows }) => rows),
        ),
      );

      expect(new Set(states.flat().map(({ role, school }) => `${role} ${school}`))).toStrictEqual(
        new Set(["zoonk_service null"]),
      );

      await expect(db.$count(tables.schoolPeople)).rejects.toMatchObject(DENIED);
    });

    it("never says saved when a query inside had failed and its error was caught", async () => {
      const change = await open(world.home.schoolId);
      const id = randomUUID();
      const person = { givenName: "Lost", id, searchName: "lost" };

      const saving = inSchools({ change, read: [] }, async (client) => {
        await client.insert(tables.schoolPeople).values(person);

        await client
          .insert(tables.schoolPeople)
          .values(person)
          .returning()
          .then(foundRow)
          .catch(() => null);

        return "saved";
      });

      await expect(saving).rejects.toMatchObject(saying(/current transaction is aborted/u));

      await expect(
        inSchools({ read: [world.home.schoolId] }, (client) =>
          client.$count(tables.schoolPeople, eq(tables.schoolPeople.id, id)),
        ),
      ).resolves.toBe(0);
    });

    it.each([
      ["a birth date", { birthDate: new Date("2015-03-02") }],
      ["an official number", { officialNumberDigest: "digest" }],
      ["a photo", { photoUrl: "https://example.test/face.jpg" }],
    ])("keeps %s out of a practice space, added or edited in", async (_, more) => {
      const change = await open(world.practice.schoolId);
      const { personId } = world.practice;

      expect(change.keepsRecords).toBe(false);

      await expect(
        inSchools({ change, read: [] }, (client) =>
          client
            .insert(tables.schoolPeople)
            .values({ givenName: "Kim", searchName: "kim", ...more })
            .returning()
            .then(foundRow),
        ),
      ).rejects.toMatchObject(OUTSIDE);

      await expect(
        inSchools({ change, read: [] }, (client) =>
          client.update(tables.schoolPeople).set(more).where(eq(tables.schoolPeople.id, personId)),
        ),
      ).rejects.toMatchObject(OUTSIDE);
    });

    it("keeps families, health notes and a child's keys out of a practice space", async () => {
      const change = await open(world.practice.schoolId);
      const { enrollmentId, personId } = world.practice;
      const happenedOn = new Date("2026-09-01");

      const writes = [
        (client: SchoolsDb): Promise<unknown> =>
          client
            .insert(tables.guardians)
            .values({ adultId: personId, childId: personId, relation: "aunt" })
            .returning()
            .then(foundRow),
        (client: SchoolsDb): Promise<unknown> =>
          client
            .insert(tables.personNotes)
            .values({ area: "health", happenedOn, kind: "allergy", personId })
            .returning()
            .then(foundRow),
        (client: SchoolsDb): Promise<unknown> =>
          client
            .insert(tables.schoolKeys)
            .values({ digest: randomUUID(), enrollmentId, kind: "card" })
            .returning()
            .then(foundRow),
      ];

      const outcomes = await Promise.all(
        writes.map((write) =>
          inSchools({ change, read: [] }, write).then(
            () => "saved",
            (error: unknown) =>
              /row-level security policy/u.test(String(error instanceof Error && error.cause))
                ? "refused"
                : String(error),
          ),
        ),
      );

      expect(outcomes).toStrictEqual(["refused", "refused", "refused"]);

      await expect(
        inSchools({ change, read: [] }, (client) =>
          client
            .insert(tables.personNotes)
            .values({ area: "notes", happenedOn, kind: "good", personId })
            .returning()
            .then(foundRow),
        ),
      ).resolves.toMatchObject({ area: "notes" });
    });

    it("keeps no student records in a place whose privacy law nobody read", async () => {
      await db
        .update(tables.schools)
        .set({ place: "ZZ" })
        .where(eq(tables.schools.id, world.sibling.schoolId));

      await expect(readSchoolFacts(world.sibling.schoolId)).resolves.toMatchObject({
        isConfirmed: true,
        keepsRecords: false,
      });
    });
  });

  describe("the shared library", () => {
    const name = `National math ${randomUUID()}`;

    const framework = {
      language: "en",
      name,
      publisher: "The ministry",
      publisherId: name,
      textUse: "show" as const,
      version: "2026",
    };

    const item = { isTeachable: true, kind: "standard", position: 1, text: "Compare fractions" };

    async function writeFramework(client: Pick<SchoolsDb, "insert">) {
      const { id, schoolId } = await client
        .insert(tables.curriculumFrameworks)
        .values(framework)
        .returning()
        .then(foundRow);

      const written = await client
        .insert(tables.curriculumItems)
        .values({ ...item, frameworkId: id, publisherId: "6.RP.3" })
        .returning()
        .then(foundRow);

      return { itemId: written.id, schoolId };
    }

    it("shows everyone what's shared, and a school's own copy of it to that school alone", async () => {
      const change = await open(world.home.schoolId);

      const shared = await changeSharedLibrary(writeFramework);

      // The same publisher, name and version: a school may bring a curriculum we have too.
      const own = await inSchools({ change, read: [] }, writeFramework);

      expect([shared.schoolId, own.schoolId]).toStrictEqual([SHARED_LIBRARY, world.home.schoolId]);

      const list = { columns: { id: true }, where: { framework: { name } } } as const;

      const mine = await inSchools({ read: [world.home.schoolId] }, (client) =>
        client.query.curriculumItems.findMany(list),
      );

      const theirs = await inSchools({ read: [world.stranger.schoolId] }, (client) =>
        client.query.curriculumItems.findMany(list),
      );

      const everyones = await readSharedLibrary((client) =>
        client.query.curriculumItems.findMany(list),
      );

      expect(mine).toHaveLength(2);
      expect(theirs).toStrictEqual([{ id: shared.itemId }]);
      expect(everyones).toStrictEqual(theirs);
    });

    it("isn't a school's to change, and holds nothing under a school's own curriculum", async () => {
      const change = await open(world.home.schoolId);

      const own = await inSchools({ change, read: [] }, (client) =>
        client
          .insert(tables.curriculumFrameworks)
          .values({ ...framework, version: "ours" })
          .returning()
          .then(foundRow),
      );

      await expect(
        inSchools({ change, read: [] }, (client) =>
          client
            .update(tables.curriculumFrameworks)
            .set({ credit: "Changed" })
            .where(eq(tables.curriculumFrameworks.schoolId, SHARED_LIBRARY)),
        ),
      ).resolves.toMatchObject({ rowCount: 0 });

      await expect(
        changeSharedLibrary((client) =>
          client
            .insert(tables.curriculumItems)
            .values({ ...item, frameworkId: own.id, publisherId: "x" })
            .returning()
            .then(foundRow),
        ),
      ).rejects.toMatchObject(saying(/foreign key/iu));
    });
  });
});
