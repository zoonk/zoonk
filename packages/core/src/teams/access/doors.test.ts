import { randomUUID } from "node:crypto";
import { type SQL, db, eq, matching, sql, tables } from "@zoonk/db";
import { relations } from "@zoonk/db/tables/relations";
import { TEAMS_COMPANY_TABLES, TEAMS_OWN_TABLES } from "@zoonk/db/teams-tables";
import { beforeEach, describe, expect, expectTypeOf, it } from "vitest";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { type PeopleDb, companyDb } from "./company-db";
import { type OwnDb, ownDb } from "./own-db";
import { systemDb } from "./system-db";

/** What a caller sends when no type stops it. */
type Untyped = Record<string, (...sent: unknown[]) => Untyped & PromiseLike<unknown>> & {
  query: Record<string, Record<"findFirst" | "findMany", (args?: object) => Promise<unknown>>>;
};

function untyped(door: object): Untyped {
  return door as Untyped;
}

function countEverybody({ organizationId }: TeamsWorld) {
  return db.$count(tables.teamsPeople, eq(tables.teamsPeople.organizationId, organizationId));
}

async function namesOf({ db: client }: TeamsWorld): Promise<string[]> {
  const groups = await client.query.teamsGroups.findMany();
  return groups.map(({ name }) => name).toSorted();
}

function byDigest(row: Record<string, SQL>) {
  return [row.inviteDigest];
}

const AROUND = ["execute", "select", "selectDistinct", "selectDistinctOn", "transaction", "with"];

describe("a door", () => {
  let mine: TeamsWorld;
  let theirs: TeamsWorld;

  beforeEach(async () => {
    [mine, theirs] = await Promise.all([
      makeTeamsWorld({ hasOwnThings: true }),
      makeTeamsWorld({ hasOwnThings: true }),
    ]);
  });

  const openCompany = (reach: Parameters<typeof companyDb>[1]["reach"]) =>
    companyDb(db, { organizationId: mine.organizationId, personId: mine.people.leo.id, reach });

  const openTeam = (...personas: Persona[]) =>
    openCompany({
      earlierIds: [mine.people.carla.id],
      groupIds: [mine.groupId("Support"), mine.groupId("Warehouse")],
      kind: "teams",
      personIds: personas.map((persona) => mine.people[persona].id),
    });

  const openOwn = (persona: Persona) =>
    ownDb(db, {
      organizationId: mine.organizationId,
      personId: mine.people[persona].id,
      role: "learns",
      userId: mine.people[persona].userId,
    });

  describe("with nothing asked", () => {
    it("reads and counts one company, whichever door it is", async () => {
      const everybody = await countEverybody(mine);

      const company = openCompany({ kind: "everyone" });
      const by = { by: ["organizationId"] } as const;

      const counts = await Promise.all([
        mine.db.$count(tables.teamsPeople),
        company.$count(tables.teamsPeople),
      ]);

      const lists = await Promise.all([
        mine.db.query.teamsPeople.findMany(),
        company.query.teamsPeople.findMany(),
      ]);

      const groups = await Promise.all([
        mine.db.$groups(tables.teamsPeople, by),
        company.$groups(tables.teamsPeople, by),
      ]);

      expect(everybody).toBeGreaterThan(1);
      expect(counts).toStrictEqual([everybody, everybody]);
      expect(lists.map((people) => people.length)).toStrictEqual([everybody, everybody]);
      expect(groups.flat().map(({ count }) => count)).toStrictEqual([everybody, everybody]);
    });

    it("changes and deletes one company's, and keeps to it under a condition of another's", async () => {
      const ofTheirs = matching.teamsNotes({ organizationId: theirs.organizationId });
      const before = await theirs.db.query.teamsNotes.findMany();

      const changed = await mine.db.update(tables.teamsNotes).set({ words: "Changed" }).returning();
      const reached = await mine.db.update(tables.teamsNotes).set({ words: "No" }).where(ofTheirs);
      const missed = await mine.db.delete(tables.teamsNotes).where(ofTheirs);
      const deleted = await mine.db.delete(tables.teamsNotes);

      expect(before.length).toBeGreaterThan(0);
      expect(changed).toHaveLength(before.length);
      expect([reached.rowCount, missed.rowCount]).toStrictEqual([0, 0]);
      expect(deleted.rowCount).toBe(before.length);
      await expect(theirs.db.query.teamsNotes.findMany()).resolves.toStrictEqual(before);
    });

    it("counts, changes and deletes what's one person's own, and nobody else's", async () => {
      const own = openOwn("nina");
      const { userId } = mine.people.nina;
      const whose = matching.teamsOwnParts({ organizationId: mine.organizationId, userId });
      const ofNina = await db.$count(tables.teamsOwnParts, whose);
      const every = await mine.db.$count(tables.teamsOwnParts);

      const counted = await own.$count(tables.teamsOwnParts);
      const changed = await own.update(tables.teamsOwnParts).set({ seconds: 7 });
      const deleted = await own.delete(tables.teamsOwnParts);

      expect(ofNina).toBeGreaterThan(0);
      expect(every).toBeGreaterThan(ofNina);
      expect([counted, changed.rowCount, deleted.rowCount]).toStrictEqual([ofNina, ofNina, ofNina]);
      await expect(mine.db.$count(tables.teamsOwnParts)).resolves.toBe(every - ofNina);
    });
  });

  describe("asked for nobody", () => {
    it("finds, changes and counts nobody, at any depth", async () => {
      const everybody = await countEverybody(mine);

      const found = await Promise.all(
        [
          { OR: [] },
          { AND: [{ OR: [] }] },
          { groups: { OR: [] } },
          { id: { in: [] } },
          { NOT: { OR: [] } },
        ].map(async (where) => (await mine.db.query.teamsPeople.findMany({ where })).length),
      );

      expect(found).toStrictEqual([0, 0, 0, 0, everybody]);
    });

    it("keeps to one company under a condition that has an OR of its own", async () => {
      const everyone = await countEverybody(mine);

      await expect(mine.db.$count(tables.teamsPeople, sql`false OR true`)).resolves.toBe(everyone);
    });

    it("refuses a condition that says nothing, which would be everybody", async () => {
      const door = untyped(mine.db);

      expect(() => door.delete?.(tables.teamsNotes).where?.(door.nothing)).toThrow("empty");

      await expect(
        door.query.teamsPeople?.findMany({ where: { id: door.nothing } }),
      ).rejects.toThrow("undefined");
    });
  });

  describe("sent whose a row is", () => {
    it("stamps its own over it, on a new row and on a change", async () => {
      const door = untyped(mine.db);
      const sent = { name: "Night shift", organizationId: theirs.organizationId };
      await door.insert?.(tables.teamsGroups).values?.([sent]);
      await door.update?.(tables.teamsGroups).set?.({ organizationId: theirs.organizationId });

      const own = untyped(openOwn("nina"));
      const { noah } = mine.people;

      await own
        .insert?.(tables.practiceRuns)
        .values?.({
          channel: "chat",
          organizationId: theirs.organizationId,
          page: { from: "a test" },
          userId: noah.userId,
        });

      await own
        .insert?.(tables.teamsNotes)
        .values?.({
          fromId: noah.id,
          kind: "wrong",
          organizationId: theirs.organizationId,
          trainingId: mine.refunds.trainingId,
          words: "Not from Noah",
        });

      const run = await db.query.practiceRuns.findFirst({
        where: { RAW: (row) => sql`${row.page} ->> 'from' = 'a test'`, userId: noah.userId },
      });

      const note = await mine.db.query.teamsNotes.findFirst({ where: { words: "Not from Noah" } });

      await expect(namesOf(mine)).resolves.toStrictEqual(["Night shift", "Support", "Warehouse"]);
      await expect(namesOf(theirs)).resolves.toStrictEqual(["Support", "Warehouse"]);
      expect(run).toBeUndefined();
      expect(note?.fromId).toBe(mine.people.nina.id);
    });
  });

  it("opens the tables that are its own and no other, and nothing that goes around it", () => {
    const company = openCompany({ kind: "everyone" });
    const own = openOwn("nina");

    expect(Object.keys(company.query).toSorted()).toStrictEqual(TEAMS_COMPANY_TABLES.toSorted());

    expect(Object.keys(systemDb(db, mine.organizationId).query).toSorted()).toStrictEqual(
      [...TEAMS_COMPANY_TABLES, ...TEAMS_OWN_TABLES].toSorted(),
    );

    for (const door of [company, own, mine.db].map((one) => untyped(one))) {
      expect(AROUND.filter((name) => name in door)).toStrictEqual([]);
      expect(() => door.$count?.(tables.users)).toThrow("users");
      expect(() => door.insert?.(tables.users)).toThrow("users");
      expect(() => door.update?.(tables.members)).toThrow("members");
      expect(() => door.delete?.(tables.organizations)).toThrow("organizations");
    }

    const door = untyped(company);

    for (const name of TEAMS_OWN_TABLES) {
      const { table } = relations[name];

      expect(() => door.$count?.(table)).toThrow(name);
      expect(() => door.$groups?.(table, { by: ["userId"] })).toThrow(name);
      expect(() => door.insert?.(table)).toThrow(name);
      expect(() => door.update?.(table)).toThrow(name);
      expect(() => door.delete?.(table)).toThrow(name);
    }
  });

  describe("to a company, for whoever leads a team", () => {
    it("reaches the certificates of an earlier row of somebody theirs, and nothing else of it", async () => {
      const { carla, elena, nina } = mine.people;
      const doneOn = new Date("2026-02-02");

      await mine.db
        .insert(tables.teamsProofs)
        .values(
          [carla, elena, nina].map((person) => ({
            code: randomUUID(),
            confirmedBy: "Maya Torres",
            doneOn,
            personId: person.id,
            personName: "Somebody",
            source: "elsewhere" as const,
            title: "First aid",
          })),
        );

      const door = openTeam("nina");
      const proofs = await door.query.teamsProofs.findMany({ where: { title: "First aid" } });
      const others = { personId: { in: [carla.id, elena.id] } };
      const ofElena = matching.teamsProofs({ personId: elena.id });
      const ofBoth = matching.teamsProofs({ ...others, title: "First aid" });

      expect(new Set(proofs.map(({ personId }) => personId))).toStrictEqual(
        new Set([carla.id, nina.id]),
      );

      await expect(door.$count(tables.teamsProofs, ofBoth)).resolves.toBe(1);
      await expect(door.$count(tables.teamsProofs, ofElena)).resolves.toBe(0);
      await expect(door.query.teamsWorks.findMany({ where: others })).resolves.toStrictEqual([]);
      await expect(door.query.teamsStays.findMany({ where: others })).resolves.toStrictEqual([]);

      await expect(
        door.query.teamsPeople.findMany({ where: { id: others.personId } }),
      ).resolves.toStrictEqual([]);
    });

    it("cuts what a read brings along, however deep, as if it were asked for alone", async () => {
      const door = openTeam("nina");
      const { nina } = mine.people;

      const [group, training] = await Promise.all([
        door.query.teamsGroups.findMany({
          with: { people: { with: { person: { with: { works: true } } } } },
        }),
        door.query.teamsTrainings.findFirst({
          where: { id: mine.refunds.trainingId },
          with: { assignments: { with: { works: { with: { person: true } } } } },
        }),
      ]);

      const inGroups = group.flatMap(({ people }) => people);
      const works = training?.assignments.flatMap((assignment) => assignment.works) ?? [];

      expect(inGroups.map(({ person }) => person.id)).toStrictEqual([nina.id]);
      expect(works.length).toBeGreaterThan(0);
      expect(new Set(works.map(({ person }) => person.id))).toStrictEqual(new Set([nina.id]));

      const all = await door.query.teamsWorks.findMany();

      expect(new Set(all.map(({ personId }) => personId))).toStrictEqual(new Set([nina.id]));
      await expect(door.$count(tables.teamsWorks)).resolves.toBe(all.length);

      await expect(
        door.query.teamsWorks.findMany({ where: { personId: mine.people.noah.id } }),
      ).resolves.toStrictEqual([]);
    });

    it("says no more than a name of whoever they don't reach", async () => {
      const door = openTeam("nina");
      const where = { id: mine.refunds.trainingId };

      const named = await door.query.teamsTrainings.findFirst({
        where,
        with: { keeper: { columns: { id: true, name: true } } },
      });

      const more = [
        true,
        {},
        { columns: { email: true, id: true } },
        { columns: { email: false } },
        { columns: { name: true }, with: { works: true } },
        { columns: { name: true }, extras: { email: sql`email` } },
      ];

      expect(named?.keeper).toStrictEqual({ id: mine.people.writer.id, name: "Aisha Bello" });

      for (const keeper of more) {
        expect(() =>
          untyped(door).query.teamsTrainings?.findFirst({ where, with: { keeper } }),
        ).toThrow("`id` and a `name` alone");
      }
    });

    it("takes no SQL of a read's own, which could go past the cut", () => {
      const door = untyped(openTeam("nina"));
      const extras = { secret: sql<string>`(select email from teams_people limit 1)` };
      const raw = { RAW: sql`true` };
      const read = (args: object) => () => door.query.teamsPeople?.findMany(args);

      expect(read({ extras })).toThrow("extras");
      expect(read({ with: { works: { extras } } })).toThrow("extras");
      expect(read({ where: raw })).toThrow("RAW");
      expect(read({ where: { AND: [{ NOT: raw }] } })).toThrow("RAW");
      expect(read({ with: { works: { where: raw } } })).toThrow("RAW");
      expect(read({ where: sql`true` })).toThrow("by a filter");
    });

    it("never says who wrote a note without a name, by a count, a sort or a filter", () => {
      const door = untyped(openCompany({ kind: "everyone" }));
      const { nina } = mine.people;
      const wrote = matching.teamsNotes({ fromId: nina.id });

      expect(() => door.$count?.(tables.teamsNotes, wrote)).toThrow("who wrote");
      expect(() => door.$groups?.(tables.teamsNotes, { by: ["fromId"] })).toThrow("who wrote");

      return Promise.all(
        [
          { where: { fromId: nina.id } },
          { where: { OR: [{ showsName: false }] } },
          { orderBy: { fromId: "asc" } },
          { extras: { by: sql`from_id` } },
          { with: { from: true } },
        ].map((args) =>
          expect(door.query.teamsNotes?.findMany(args)).rejects.toThrow("isn't shown"),
        ),
      );
    });
  });

  describe("of one person's own, to what the company reads too", () => {
    it("names no column they aren't shown, however it's asked for", () => {
      const door = untyped(openOwn("nina"));
      const read = (args: object) => () => door.query.teamsPeople?.findMany(args);

      expect(read({ where: { inviteDigest: "a" } })).toThrow("inviteDigest");
      expect(read({ where: { NOT: { AND: [{ userId: "a" }] } } })).toThrow("userId");
      expect(read({ where: { groups: { leads: true } } })).toThrow("groups");
      expect(read({ where: { RAW: sql`true` } })).toThrow("RAW");
      expect(read({ where: sql`true` })).toThrow("SQL");
      expect(read({ orderBy: { userId: "asc" } })).toThrow("userId");
      expect(read({ columns: { inviteDigest: true } })).toThrow("columns");
      expect(read({ extras: { digest: sql`invite_digest` } })).toThrow("extras");
      expect(read({ with: { works: true } })).toThrow("with");
    });

    it("sorts by what they're shown and nothing else", async () => {
      const door = openOwn("nina");

      await expect(
        door.names.findMany({ orderBy: (row) => [sql`${row.name} desc`] }),
      ).resolves.not.toStrictEqual([]);

      await expect(
        untyped(door).query.teamsPeople?.findMany({ orderBy: byDigest }),
      ).rejects.toThrow("inviteDigest");
    });

    it("changes the few columns that are theirs, of their own rows", async () => {
      const door = openOwn("nina");
      const sent = { language: "es", name: "Somebody", role: "owns" };
      const changed = await untyped(door).update?.(tables.teamsPeople).set?.(sent);
      const people = await mine.db.query.teamsPeople.findMany({ where: { language: "es" } });

      expect(changed).toMatchObject({ rowCount: 1 });

      expect(people).toMatchObject([
        { id: mine.people.nina.id, name: "Nina Park", role: "learns" },
      ]);

      const { teamsPeople, teamsShownPractices, teamsWorks } = tables;
      const own = untyped(door);

      expect(() => own.$count?.(teamsWorks)).toThrow("teamsWorks");
      expect(() => own.insert?.(teamsPeople)).toThrow("teamsPeople");
      expect(() => own.delete?.(teamsPeople)).toThrow("teamsPeople");
      expect(() => own.update?.(teamsWorks)).toThrow("teamsWorks");
      expect(() => own.delete?.(teamsShownPractices).where?.(sql`true`)).toThrow("SQL");

      expect(() =>
        own.delete?.(teamsShownPractices).where?.({ organizationId: theirs.organizationId }),
      ).toThrow("organizationId");
    });

    it("leaves what they showed before they left on the record they had then", async () => {
      const { marcus, nina } = mine.people;

      const door = ownDb(db, {
        everPersonIds: [marcus.id],
        organizationId: mine.organizationId,
        personId: nina.id,
        role: "learns",
        userId: nina.userId,
      });

      const listShown = () =>
        mine.db.query.teamsShownPractices.findMany({
          columns: { answerSeenAt: true, id: true, personId: true },
          orderBy: { id: "asc" },
          where: { personId: { in: [marcus.id, nina.id] } },
        });

      const before = await listShown();
      const answerSeenAt = new Date("2026-03-04");
      await door.update(tables.teamsShownPractices).set({ answerSeenAt });

      expect(new Set(before.map(({ personId }) => personId)).size).toBe(2);

      await expect(listShown()).resolves.toStrictEqual(
        before.map((practice) => ({ ...practice, answerSeenAt })),
      );
    });

    it("has types that don't know those columns either", () => {
      type Asked = NonNullable<Parameters<OwnDb["query"]["teamsPeople"]["findMany"]>[0]>;
      type Note = Awaited<ReturnType<PeopleDb["query"]["teamsNotes"]["findMany"]>>[number];
      type NoteAsked = NonNullable<Parameters<PeopleDb["query"]["teamsNotes"]["findMany"]>[0]>;

      expectTypeOf<NonNullable<Asked["where"]>>().not.toHaveProperty("inviteDigest");
      expectTypeOf<NonNullable<Asked["where"]>>().not.toHaveProperty("RAW");
      expectTypeOf<NonNullable<Asked["where"]>>().not.toHaveProperty("groups");
      expectTypeOf<Asked>().not.toHaveProperty("extras");
      expectTypeOf<Asked>().not.toHaveProperty("with");
      expectTypeOf<NonNullable<NoteAsked["where"]>>().not.toHaveProperty("fromId");
      expectTypeOf<Note>().not.toHaveProperty("showsName");
      expectTypeOf<OwnDb>().not.toHaveProperty("execute");
      expectTypeOf<PeopleDb>().not.toHaveProperty("select");
    });
  });
});
