import { randomUUID } from "node:crypto";
import { getAiLock } from "@zoonk/ai/ai-lock";
import { db, eq, foundRow, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { headers } from "next/headers";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { type Persona, type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { signInToSchool, signInWithSchoolSession } from "../_test-utils/sign-in";
import {
  defineSchoolChange,
  defineSchoolList,
  defineSchoolRead,
  refuse,
} from "./define-school-capability";
import { type SchoolsDb, inSchools } from "./in-schools";
import { askSchool, changeSchool, openSchoolRecord } from "./run-school-capability";
import { recordSecondStep } from "./second-step";
import { workInSchool } from "./work-in-school";

const ofClass = z.strictObject({ classId: uuidSchema() });
const ofPerson = z.strictObject({ personId: uuidSchema() });
const ids = z.array(z.strictObject({ id: z.string() }));

function ofSchool({ schoolId }: { schoolId: string }) {
  return { school: schoolId };
}

/** A read whose writer forgot every filter. */
const everybody = defineSchoolRead({
  area: "people",
  input: ofClass,
  name: "everybody",
  output: ids,
  run: ({ db: client }) => client.query.schoolPeople.findMany({ columns: { id: true } }),
  target: ({ classId }) => ({ class: classId }),
});

const listPeople = defineSchoolList({
  area: "people",
  audiences: ["family", "staff", "student"],
  from: ({ schoolId }) => (schoolId ? { school: schoolId } : "everySchool"),
  input: z.strictObject({ schoolId: uuidSchema().optional() }),
  name: "listPeople",
  output: ids,
  run: ({ reach }) =>
    reach.schoolPeople.findMany({ columns: { id: true }, where: { enrollments: true } }),
});

const renameStudent = defineSchoolChange({
  area: "attendance",
  fromQueue: true,
  input: z.strictObject({ name: z.string(), personId: uuidSchema() }),
  name: "renameStudent",
  output: z.object({ name: z.string() }),
  run: async ({ db: client }, { name, personId }) => {
    if (name === "") {
      refuse("empty");
    }

    const person = foundRow(await client.query.schoolPeople.findFirst({ where: { id: personId } }));

    await client
      .update(tables.schoolPeople)
      .set({ calledName: name })
      .where(eq(tables.schoolPeople.id, personId));

    return {
      after: { calledName: name },
      before: { calledName: person.calledName },
      // `secret` isn't declared, so it must never leave.
      output: { name, secret: "the test's key" },
    };
  },
  target: ({ personId }) => ({ person: personId }),
});

const openHealth = defineSchoolRead({
  area: "health",
  input: ofPerson,
  name: "openHealth",
  output: z.strictObject({ count: z.number() }),
  run: async ({ db: client, target }) => ({
    count: await client.$count(
      tables.personNotes,
      eq(tables.personNotes.personId, target.personId ?? ""),
    ),
  }),
  target: ({ personId }) => ({ person: personId }),
});

function peek<T>(schoolId: string, run: (client: SchoolsDb) => Promise<T>) {
  return inSchools({ read: [schoolId] }, run);
}

describe("a school's capabilities", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();
  });

  function readHistory(capability: string, personId: string) {
    return peek(world.home.schoolId, (client) =>
      client.query.schoolHistories.findMany({
        orderBy: { id: "asc" },
        where: { capability, personId },
      }),
    );
  }

  describe("a read", () => {
    it("shows a teacher nobody from the school where they're a parent, even with no filter", async () => {
      await signInToSchool(world.accounts.teacherAndParent);

      const answer = await askSchool(everybody, { classId: world.home.classId });
      const seen = answer.status === "ready" ? answer.data.map(({ id }) => id) : [];

      const outside = await peek(world.stranger.schoolId, (client) =>
        client.query.schoolPeople.findMany({ columns: { id: true } }),
      );

      expect(seen).toContain(world.home.personId);
      expect(outside.filter(({ id }) => seen.includes(id))).toStrictEqual([]);
    });

    it.each<[Persona, ("ava" | "ben" | "noah")[]]>([
      ["principal", ["ava", "ben", "noah"]],
      ["townOffice", ["ava", "ben", "noah"]],
      ["homeroom", ["ava", "ben"]],
      ["mathTeacher", ["ava", "ben"]],
      ["helper", ["ava"]],
      ["mother", ["ava"]],
      ["student", ["ava"]],
      ["father", []],
      ["former", []],
      ["finance", []],
    ])("lists for %s only whom they reach", async (persona, expected) => {
      await world.signIn(persona);

      const students = await peek(world.home.schoolId, (client) =>
        client.query.enrollments.findMany({ with: { person: true } }),
      );

      const names = new Map(
        students.map(({ person }) => [person.id, person.givenName.toLowerCase()]),
      );

      const answer = await askSchool(listPeople, { schoolId: world.home.schoolId });
      const seen = answer.status === "ready" ? answer.data.map(({ id }) => names.get(id)) : [];

      expect(new Set(seen)).toStrictEqual(new Set(expected));
      expect(seen).toHaveLength(expected.length);
    });

    it("joins every school of someone in two, each by what they are there", async () => {
      await signInToSchool(world.accounts.teacherAndParent);
      const answer = await askSchool(listPeople, {});
      const seen = answer.status === "ready" ? answer.data.map(({ id }) => id) : [];

      // Two students of the class they teach, and their own child at the other school.
      expect(seen).toHaveLength(3);
      expect(seen).toContain(world.stranger.personId);
    });

    it("asks nobody's session twice: an ended one is out at once", async () => {
      const sessionId = await world.signIn("principal");
      await db.delete(tables.sessions).where(eq(tables.sessions.id, sessionId));

      await expect(askSchool(everybody, { classId: world.home.classId })).resolves.toStrictEqual({
        status: "signedOut",
      });
    });
  });

  it("reaches no model from anything a school's code runs", async () => {
    const seen: unknown[] = [];
    const look = () => seen.push(getAiLock());
    const input = z.strictObject({ schoolId: uuidSchema() });
    const spec = { area: "settings" as const, input, name: "look", output: z.object({}) };

    const load = async () => {
      look();
    };

    const run = async () => {
      look();
      return {};
    };

    const { schoolId } = world.home;
    await world.signIn("principal");

    await askSchool(defineSchoolRead({ ...spec, load, run, target: ofSchool }), { schoolId });
    await askSchool(defineSchoolList({ ...spec, from: () => "everySchool", run }), { schoolId });

    await changeSchool(
      defineSchoolChange({
        ...spec,
        load,
        run: async () => ({ after: {}, before: null, output: await run() }),
        target: ofSchool,
      }),
      { schoolId },
    );

    await workInSchool(schoolId, run);

    expect(seen).toStrictEqual(Array.from({ length: 6 }, () => ({ allows: "nothing" })));
  });

  describe("a private record", () => {
    it("asks for a second step, then writes down who opened it", async () => {
      const sessionId = await world.signIn("office");
      const { personId } = world.home;

      await expect(openSchoolRecord(openHealth, { personId })).resolves.toStrictEqual({
        status: "secondStepNeeded",
      });

      await expect(readHistory("openHealth", personId)).resolves.toStrictEqual([]);

      await recordSecondStep({ sessionId, userId: world.accounts.office.id });

      await expect(openSchoolRecord(openHealth, { personId })).resolves.toStrictEqual({
        data: { count: 0 },
        status: "ready",
      });

      await expect(readHistory("openHealth", personId)).resolves.toMatchObject([
        { action: "see", actorName: "Olga Rossi", actorRole: "office", area: "health" },
      ]);
    });

    it("writes nothing down for someone who isn't let in", async () => {
      const sessionId = await world.signIn("mathTeacher");
      await recordSecondStep({ sessionId, userId: world.accounts.mathTeacher.id });
      const before = await readHistory("openHealth", world.home.personId);

      await expect(
        openSchoolRecord(openHealth, { personId: world.home.personId }),
      ).resolves.toStrictEqual({ status: "notFound" });

      await expect(readHistory("openHealth", world.home.personId)).resolves.toHaveLength(
        before.length,
      );
    });
  });

  describe("a change", () => {
    it("keeps what was and what is, and lets out only what it declared", async () => {
      await world.signIn("mathTeacher");
      const { personId } = world.home;

      await expect(changeSchool(renameStudent, { name: "Avie", personId })).resolves.toStrictEqual({
        data: { name: "Avie" },
        status: "ready",
      });

      const [entry] = await readHistory("renameStudent", personId);

      expect(entry).toMatchObject({
        action: "change",
        actorName: "Marina Duarte",
        actorRole: "teacher",
        after: { calledName: "Avie" },
        before: { calledName: null },
        targetId: personId,
      });
    });

    it("saves nothing when it's refused, and says why", async () => {
      await world.signIn("mathTeacher");

      await expect(
        changeSchool(renameStudent, { name: "", personId: world.home.personId }),
      ).resolves.toStrictEqual({ reason: "empty", status: "refused" });
    });

    it("sent twice at once with one key is saved once, and both hear the same", async () => {
      await world.signIn("homeroom");
      const { personId } = world.home;
      const key = randomUUID();
      const before = await readHistory("renameStudent", personId);

      const answers = await Promise.all(
        Array.from({ length: 5 }, () =>
          changeSchool(renameStudent, { name: "Avinha", personId }, { key }),
        ),
      );

      expect(new Set(answers.map((answer) => JSON.stringify(answer)))).toStrictEqual(
        new Set([JSON.stringify({ data: { name: "Avinha" }, status: "ready" })]),
      );

      await expect(readHistory("renameStudent", personId)).resolves.toHaveLength(before.length + 1);

      await expect(
        changeSchool(renameStudent, { name: "Someone else", personId }, { key }),
      ).resolves.toStrictEqual({ reason: "alreadySent", status: "refused" });
    });

    it("gives someone who left no old answer, and keeps a late one for the office", async () => {
      await world.signIn("substitute");
      const { personId, schoolId } = world.home;
      const key = randomUUID();
      const late = randomUUID();
      await changeSchool(renameStudent, { name: "Before", personId }, { key });

      await workInSchool(schoolId, ({ db: client }) =>
        client
          .update(tables.schoolRoles)
          .set({ endsAt: new Date() })
          .where(eq(tables.schoolRoles.personId, world.staffId("substitute"))),
      );

      await expect(askSchool(everybody, { classId: world.home.classId })).resolves.toStrictEqual({
        status: "notFound",
      });

      // Neither says what's there now, nor what came of the first one.
      await expect(
        changeSchool(renameStudent, { name: "Before", personId }, { key }),
      ).resolves.toStrictEqual({ status: "held" });

      await expect(
        changeSchool(renameStudent, { name: "After", personId }, { key: late }),
      ).resolves.toStrictEqual({ status: "held" });

      const [person, held] = await peek(schoolId, async (client) => [
        foundRow(await client.query.schoolPeople.findFirst({ where: { id: personId } })),
        await client.query.schoolReceipts.findMany({ where: { outcome: "held" } }),
      ]);

      expect(person.calledName).toBe("Before");
      expect(held).toMatchObject([{ capability: "renameStudent", key: late }]);
      expect(held[0]?.asked).not.toContain("After");
    });

    it("waits for a role that's being ended, and then isn't made", async () => {
      const { schoolId } = world.home;
      const ending = Promise.withResolvers<null>();
      const ended = Promise.withResolvers<null>();
      await world.signIn("coordinator");

      const end = workInSchool(schoolId, async ({ db: client }) => {
        await client
          .update(tables.schoolRoles)
          .set({ endsAt: new Date() })
          .where(eq(tables.schoolRoles.personId, world.staffId("coordinator")));

        ending.resolve(null);
        await ended.promise;
      });

      await ending.promise;

      const change = changeSchool(renameStudent, {
        name: "Too late",
        personId: world.home.personId,
      });

      // The change is waiting on the role's row by the time the other one commits.
      await vi.waitFor(async () => {
        const waiting = (
          await db.execute<object>(sql`
        SELECT pid FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()`)
        ).rows;

        expect(waiting).not.toHaveLength(0);
      });

      ended.resolve(null);
      await end;

      await expect(change).resolves.toStrictEqual({ status: "notFound" });
    });
  });

  describe("a child's session", () => {
    it("ends with their enrollment, and never opens another child", async () => {
      const { homeElsewhere, home } = world;
      await signInWithSchoolSession({ personId: homeElsewhere.personId, schoolId: home.schoolId });

      const listed = await askSchool(listPeople, { schoolId: home.schoolId });

      expect(listed).toStrictEqual({ data: [{ id: homeElsewhere.personId }], status: "ready" });

      await workInSchool(home.schoolId, ({ db: client }) =>
        client
          .update(tables.enrollments)
          .set({ endsOn: new Date("2026-01-01") })
          .where(eq(tables.enrollments.id, homeElsewhere.enrollmentId)),
      );

      await expect(askSchool(listPeople, { schoolId: home.schoolId })).resolves.toStrictEqual({
        status: "notFound",
      });
    });

    it("opens nothing until two people are named to answer when a child asks for someone", async () => {
      const { personId, schoolId } = world.stranger;
      await signInWithSchoolSession({ personId, schoolId });

      await expect(askSchool(listPeople, { schoolId })).resolves.toMatchObject({ status: "ready" });

      await db
        .update(tables.schools)
        .set({ settings: { helpers: [randomUUID()] } })
        .where(eq(tables.schools.id, schoolId));

      await expect(askSchool(listPeople, { schoolId })).resolves.toStrictEqual({
        status: "notFound",
      });
    });

    it("beside an adult's is nobody's", async () => {
      const { personId, schoolId } = world.home;
      await signInWithSchoolSession({ personId, schoolId });
      const request = await vi.mocked(headers)();
      await world.signIn("principal");

      vi.mocked(headers).mockResolvedValue(request);

      await expect(askSchool(listPeople, { schoolId })).resolves.toStrictEqual({
        status: "signedOut",
      });
    });
  });
});
