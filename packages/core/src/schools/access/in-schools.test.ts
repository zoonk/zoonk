import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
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

describe("a school's records", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();
  });

  const DENIED = /permission denied/u;
  const OUTSIDE = /row-level security policy/u;

  describe(inSchools, () => {
    it("is the only way in: a query that forgets it is refused, however it's written", async () => {
      const { schoolId } = world.home;

      await expect(prisma.schoolPerson.findMany()).rejects.toThrow(DENIED);
      await expect(prisma.schoolPerson.count({ where: { schoolId } })).rejects.toThrow(DENIED);
      await expect(prisma.$queryRaw`SELECT * FROM school_people`).rejects.toThrow(DENIED);

      await expect(
        prisma.school.findUnique({ include: { people: true }, where: { id: schoolId } }),
      ).rejects.toThrow(DENIED);

      await expect(
        prisma.user.findFirst({
          where: { schoolLogins: { some: { person: { givenName: "Marina" } } } },
        }),
      ).rejects.toThrow(DENIED);

      await expect(
        prisma.school.update({
          data: { people: { create: { givenName: "Eve", searchName: "eve" } } },
          where: { id: schoolId },
        }),
      ).rejects.toThrow();
    });

    it("reads the named school alone, by a filter, an include, a relation or raw SQL", async () => {
      const { home, sibling, stranger } = world;

      const seen = await inSchools({ read: [home.schoolId] }, async (db) => ({
        all: await db.schoolPerson.findMany({ select: { schoolId: true } }),
        asked: await db.schoolPerson.findMany({
          where: { id: { in: [stranger.personId, sibling.personId] } },
        }),
        injected: await db.$queryRaw<{ school_id: string }[]>`
        SELECT DISTINCT school_id FROM school_people WHERE school_id = ${stranger.schoolId}::uuid OR true`,
        related: await db.schoolClass.findMany({
          include: { enrollments: { include: { person: true } } },
          where: { enrollments: { some: { person: { givenName: "Ava" } } } },
        }),
      }));

      expect(new Set(seen.all.map(({ schoolId }) => schoolId))).toStrictEqual(
        new Set([home.schoolId]),
      );

      expect(seen.asked).toStrictEqual([]);
      expect(seen.injected).toStrictEqual([{ school_id: home.schoolId }]);
      expect(seen.related.map(({ id }) => id)).toStrictEqual([home.classId]);
    });

    it("changes only the one school, even when another may be read", async () => {
      const { home, sibling } = world;
      const change = await open(home.schoolId);

      const result = await inSchools({ change, read: [sibling.schoolId] }, async (db) => ({
        made: await db.schoolPerson.create({ data: { givenName: "Zoe", searchName: "zoe" } }),
        moved: await db.schoolPerson.updateMany({
          data: { calledName: "Taken" },
          where: { id: sibling.personId },
        }),
        removed: await db.enrollment.deleteMany({ where: { schoolId: sibling.schoolId } }),
        visible: await db.schoolPerson.count({ where: { id: sibling.personId } }),
      }));

      expect(result.made.schoolId).toBe(home.schoolId);
      expect([result.moved.count, result.removed.count, result.visible]).toStrictEqual([0, 0, 1]);
    });

    it("refuses a row for another school, a row moved to one and a parent from one", async () => {
      const { home, sibling } = world;
      const change = await open(home.schoolId);
      const reach = { change, read: [sibling.schoolId] };
      const person = { givenName: "Eve", searchName: "eve" };

      await expect(
        inSchools(reach, (db) =>
          db.schoolPerson.create({ data: { ...person, schoolId: sibling.schoolId } }),
        ),
      ).rejects.toThrow(OUTSIDE);

      await expect(
        inSchools(reach, (db) =>
          db.schoolPerson.updateMany({
            data: { schoolId: sibling.schoolId },
            where: { id: home.personId },
          }),
        ),
      ).rejects.toThrow(OUTSIDE);

      await expect(
        inSchools(reach, (db) =>
          db.enrollment.create({
            data: {
              classId: sibling.classId,
              gradeKey: "6",
              kind: "extra",
              personId: home.personId,
              startsOn: new Date("2026-09-01"),
            },
          }),
        ),
      ).rejects.toThrow(/foreign key/iu);

      // The class is this school's and the child isn't.
      await expect(
        inSchools(reach, (db) =>
          db.schoolClass.update({
            data: {
              enrollments: {
                create: {
                  gradeKey: "6",
                  kind: "extra",
                  personId: sibling.personId,
                  startsOn: new Date("2026-09-01"),
                },
              },
            },
            where: { id: home.classId },
          }),
        ),
      ).rejects.toThrow(/foreign key/iu);
    });

    it("never says itself that it's confirmed, or in a network, whose schools lend it their yes", async () => {
      const { practice, townId } = world;
      const change = await open(practice.schoolId);

      await Promise.all(
        [{ confirmedAt: new Date() }, { parentId: townId }].map((data) =>
          expect(
            inSchools({ change, read: [] }, (db) =>
              db.school.updateMany({ data, where: { id: practice.schoolId } }),
            ),
          ).rejects.toThrow(DENIED),
        ),
      );
    });

    it("writes nothing when it was opened to read", async () => {
      await expect(
        inSchools({ read: [world.home.schoolId] }, (db) =>
          db.schoolPerson.updateMany({ data: { calledName: "X" }, where: {} }),
        ),
      ).rejects.toThrow(/read-only transaction/u);
    });

    it("opens no lesson, skill or account from inside", async () => {
      await expect(
        inSchools(
          { read: [world.home.schoolId] },
          (db) => db.$queryRaw`SELECT id FROM users LIMIT 1`,
        ),
      ).rejects.toThrow(DENIED);
    });

    it("only adds to the history", async () => {
      const change = await open(world.home.schoolId);

      await expect(
        inSchools({ change, read: [] }, (db) => db.schoolHistory.deleteMany()),
      ).rejects.toThrow(DENIED);

      await expect(
        inSchools({ change, read: [] }, (db) =>
          db.schoolHistory.updateMany({ data: { actorName: "Nobody" } }),
        ),
      ).rejects.toThrow(DENIED);
    });

    it("gives the pooled connection back as it was, after a commit and after a failure", async () => {
      const change = await open(world.home.schoolId);
      const read = [change.id];

      // Nobody waits for a read's end, so what comes next on its connection is what could go wrong.
      await Promise.allSettled(
        Array.from({ length: 30 }, (_, index) =>
          inSchools(index % 3 === 0 ? { read } : { change, read: [] }, async (db) => {
            await db.schoolPerson.count();

            if (index % 2 === 0) {
              throw new Error("The write failed");
            }
          }),
        ),
      );

      const states = await Promise.all(
        Array.from(
          { length: 30 },
          () =>
            prisma.$queryRaw<{ role: string; school: string | null }[]>`
          SELECT current_user::text AS role, NULLIF(current_setting('app.school_ids', true), '') AS school`,
        ),
      );

      expect(new Set(states.flat().map(({ role, school }) => `${role} ${school}`))).toStrictEqual(
        new Set(["zoonk_service null"]),
      );

      await expect(prisma.schoolPerson.count()).rejects.toThrow(DENIED);
    });

    it("never says saved when a query inside had failed and its error was caught", async () => {
      const change = await open(world.home.schoolId);
      const id = randomUUID();
      const person = { givenName: "Lost", id, searchName: "lost" };

      const saving = inSchools({ change, read: [] }, async (db) => {
        await db.schoolPerson.create({ data: person });

        await db.schoolPerson.create({ data: person }).catch(() => null);
        return "saved";
      });

      await expect(saving).rejects.toThrow(/current transaction is aborted/u);

      await expect(
        inSchools({ read: [world.home.schoolId] }, (db) =>
          db.schoolPerson.count({ where: { id } }),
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
        inSchools({ change, read: [] }, (db) =>
          db.schoolPerson.create({ data: { givenName: "Kim", searchName: "kim", ...more } }),
        ),
      ).rejects.toThrow(OUTSIDE);

      await expect(
        inSchools({ change, read: [] }, (db) =>
          db.schoolPerson.updateMany({ data: more, where: { id: personId } }),
        ),
      ).rejects.toThrow(OUTSIDE);
    });

    it("keeps families, health notes and a child's keys out of a practice space", async () => {
      const change = await open(world.practice.schoolId);
      const { enrollmentId, personId } = world.practice;
      const happenedOn = new Date("2026-09-01");

      const writes = [
        (db: SchoolsDb): Promise<unknown> =>
          db.guardian.create({ data: { adultId: personId, childId: personId, relation: "aunt" } }),
        (db: SchoolsDb): Promise<unknown> =>
          db.personNote.create({ data: { area: "health", happenedOn, kind: "allergy", personId } }),
        (db: SchoolsDb): Promise<unknown> =>
          db.schoolKey.create({ data: { digest: randomUUID(), enrollmentId, kind: "card" } }),
      ];

      const outcomes = await Promise.all(
        writes.map((write) =>
          inSchools({ change, read: [] }, write).then(
            () => "saved",
            (error: unknown) => (OUTSIDE.test(String(error)) ? "refused" : String(error)),
          ),
        ),
      );

      expect(outcomes).toStrictEqual(["refused", "refused", "refused"]);

      await expect(
        inSchools({ change, read: [] }, (db) =>
          db.personNote.create({ data: { area: "notes", happenedOn, kind: "good", personId } }),
        ),
      ).resolves.toMatchObject({ area: "notes" });
    });

    it("keeps no student records in a place whose privacy law nobody read", async () => {
      await prisma.school.update({ data: { place: "ZZ" }, where: { id: world.sibling.schoolId } });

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

    it("shows everyone what's shared, and a school's own copy of it to that school alone", async () => {
      const change = await open(world.home.schoolId);

      const shared = await changeSharedLibrary((db) =>
        db.curriculumFramework.create({
          data: { ...framework, items: { create: { ...item, publisherId: "6.RP.3" } } },
          include: { items: true },
        }),
      );

      // The same publisher, name and version: a school may bring a curriculum we have too.
      const own = await inSchools({ change, read: [] }, (db) =>
        db.curriculumFramework.create({
          data: { ...framework, items: { create: { ...item, publisherId: "6.RP.3" } } },
          include: { items: true },
        }),
      );

      expect([shared.schoolId, own.schoolId]).toStrictEqual([SHARED_LIBRARY, world.home.schoolId]);

      const where = { framework: { name } };
      const list = { select: { id: true }, where } as const;

      const mine = await inSchools({ read: [world.home.schoolId] }, (db) =>
        db.curriculumItem.findMany(list),
      );

      const theirs = await inSchools({ read: [world.stranger.schoolId] }, (db) =>
        db.curriculumItem.findMany(list),
      );

      const everyones = await readSharedLibrary((db) => db.curriculumItem.findMany(list));

      expect(mine).toHaveLength(2);
      expect(theirs).toStrictEqual([{ id: shared.items[0]?.id }]);
      expect(everyones).toStrictEqual(theirs);
    });

    it("isn't a school's to change, and holds nothing under a school's own curriculum", async () => {
      const change = await open(world.home.schoolId);

      const own = await inSchools({ change, read: [] }, (db) =>
        db.curriculumFramework.create({ data: { ...framework, version: "ours" } }),
      );

      await expect(
        inSchools({ change, read: [] }, (db) =>
          db.curriculumFramework.updateMany({
            data: { credit: "Changed" },
            where: { schoolId: SHARED_LIBRARY },
          }),
        ),
      ).resolves.toStrictEqual({ count: 0 });

      await expect(
        changeSharedLibrary((db) =>
          db.curriculumItem.create({ data: { ...item, frameworkId: own.id, publisherId: "x" } }),
        ),
      ).rejects.toThrow(/foreign key/iu);
    });
  });
});
