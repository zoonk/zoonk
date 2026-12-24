import { randomUUID } from "node:crypto";
import { sendToDoor } from "@/_test-utils/school-door";
import {
  CAPABILITY_CASES,
  type CapabilityCase,
} from "@zoonk/core/schools/_test-utils/capability-cases";
import { makeOneSchool } from "@zoonk/core/schools/_test-utils/one-school";
import {
  LIFE_FOR_EVERY_CHILD,
  PERSONAS,
  type Persona,
  type SchoolWorld,
  type WorldPlace,
  makeSchoolWorld,
} from "@zoonk/core/schools/_test-utils/school-world";
import { signInToSchool, signOutOfSchool } from "@zoonk/core/schools/_test-utils/sign-in";
import { SCHOOL_CAPABILITIES } from "@zoonk/core/schools/capabilities";
import { PHONE_OPERATIONS } from "@zoonk/core/schools/phone/run-phone-operation";
import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("@zoonk/core/users/get-session", () => ({ getSession: vi.fn() }));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => new Map()),
  headers: vi.fn(async () => new Headers()),
}));

const errorSchema = z.object({
  error: z.object({ code: z.string(), details: z.unknown().optional() }),
});

const NOT_THERE = 404;

function send(name: string, input: unknown, key?: string) {
  return sendToDoor(name, { input, key });
}

/** Whose answer isn't "not there", asked through the door. What was put back has one person at a time. */
async function whoGetsIn({
  name,
  place,
  test,
  world,
}: {
  name: string;
  place: WorldPlace;
  test: CapabilityCase;
  world: SchoolWorld;
}): Promise<Persona[]> {
  const ask = (persona: Persona) =>
    world.as(persona, async () => {
      const { body, status } = await send(name, test.input(place, world), randomUUID());
      const shown = test.shows?.(place);
      const isInside = status !== 200 || !shown || JSON.stringify(body).includes(shown);
      return { persona, status: isInside ? status : NOT_THERE };
    });

  // A message's link is its own page's, on the web: at this door its holder is nobody.
  const people = PERSONAS.filter((persona) => persona !== "linkHolder");

  const answers = test.undo
    ? await people.reduce<Promise<Awaited<ReturnType<typeof ask>>[]>>(async (earlier, persona) => {
        const done = await earlier;
        const answer = await ask(persona);

        await test.undo?.(world);

        return [...done, answer];
      }, Promise.resolve([]))
    : await Promise.all(people.map((persona) => ask(persona)));

  const known = new Set([200, NOT_THERE, 409]);

  expect(answers.filter(({ status }) => !known.has(status))).toStrictEqual([]);

  return answers.filter(({ status }) => status !== NOT_THERE).map(({ persona }) => persona);
}

const CAPABILITIES = PHONE_OPERATIONS.flatMap(({ kind, name }) =>
  kind === "task" ? [] : [{ name }],
);

const withoutLink = (personas: readonly Persona[]) =>
  PERSONAS.filter((persona) => persona !== "linkHolder" && personas.includes(persona));

describe("the door the phone apps use", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld({ life: LIFE_FOR_EVERY_CHILD });
  });

  describe.each(CAPABILITIES)("$name", ({ name }) => {
    const test = CAPABILITY_CASES[name];

    if (!test) {
      throw new Error(`${name} has no case in capability-cases.ts`);
    }

    it("lets in whom the web lets in, and nobody else", async () => {
      await expect(whoGetsIn({ name, place: world.home, test, world })).resolves.toStrictEqual(
        withoutLink(test.can),
      );

      await expect(
        whoGetsIn({ name, place: world.homeElsewhere, test, world }),
      ).resolves.toStrictEqual(withoutLink(test.canElsewhere));

      await expect(whoGetsIn({ name, place: world.stranger, test, world })).resolves.toStrictEqual(
        [],
      );
    });
  });

  it("has nothing of what an office does at a desk, or of what only the server says", async () => {
    const left = SCHOOL_CAPABILITIES.filter(({ notOnPhone }) => notOnPhone !== null);

    const answers = await world.as("principal", () =>
      Promise.all(
        left.map(async ({ name }) => {
          const input = CAPABILITY_CASES[name]?.input(world.home, world) ?? {};
          const { status } = await send(name, input);
          return { name, status };
        }),
      ),
    );

    expect(left.length).toBeGreaterThan(0);
    expect(answers.filter(({ status }) => status !== NOT_THERE)).toStrictEqual([]);
  });

  it("asks everyone signed out to sign in, unless that's what it's for", async () => {
    signOutOfSchool();

    const answers = await Promise.all(
      PHONE_OPERATIONS.filter(
        (operation) => operation.kind !== "task" || !operation.beforeSignIn,
      ).flatMap((operation) => {
        const input = CAPABILITY_CASES[operation.name]?.input(world.home, world);

        return input
          ? [
              send(operation.name, input, randomUUID()).then(({ status }) => ({
                name: operation.name,
                status,
              })),
            ]
          : [];
      }),
    );

    expect(answers.filter(({ status }) => status !== 401)).toStrictEqual([]);
  });

  it("is nobody's door when a child's session and an adult's come together", async () => {
    const { classId } = world.home;
    await world.signIn("student");
    const { headers } = await import("next/headers");
    const child = await headers();
    await world.signIn("principal");

    await expect(send("seeClass", { classId })).resolves.toMatchObject({ status: 200 });

    vi.mocked(headers).mockResolvedValue(child);

    await expect(send("seeClass", { classId })).resolves.toMatchObject({ status: 401 });
  });

  it("says who is signed in before a family's children go to that account", async () => {
    const account = world.accounts.mathTeacher;
    await signInToSchool(account);

    await expect(
      send("signInFamily", { code: "123456", joinsAccount: false, link: "made-up" }),
    ).resolves.toMatchObject({
      body: { error: { details: { name: account.name, reason: "adultSignedIn" } } },
      status: 409,
    });
  });

  it("answers someone of two schools about each as who they are there", async () => {
    const account = world.accounts.teacherAndParent;
    await signInToSchool(account);
    const { body } = await send("whoAmI", {});

    expect(body).toMatchObject({ data: { accountId: account.id, name: account.name } });

    const { data } = z
      .object({
        data: z.object({
          schools: z.array(
            z.object({
              areas: z.record(z.string(), z.string()),
              id: z.string(),
              isFamily: z.boolean(),
            }),
          ),
        }),
      })
      .parse(body);

    const at = (id: string) => data.schools.find((school) => school.id === id);

    expect(data.schools).toHaveLength(2);
    expect(at(world.home.schoolId)).toMatchObject({ areas: { attendance: "change" } });
    expect(at(world.stranger.schoolId)).toMatchObject({ areas: {}, isFamily: true });

    // Theirs to teach at one, and only their own child's at the other.
    const classes = [world.home.classId, world.stranger.classId];
    const seen = await Promise.all(classes.map((classId) => send("seeClass", { classId })));

    expect(seen.map(({ status }) => status)).toStrictEqual([200, NOT_THERE]);
  });

  it("names the field that doesn't fit, and asks for the key of what a phone sends late", async () => {
    await world.signIn("principal");
    const wrong = await send("seeClass", { classId: "6A" });

    expect(wrong.status).toBe(400);

    expect(errorSchema.parse(wrong.body).error).toMatchObject({
      code: "VALIDATION_ERROR",
      details: [{ path: ["classId"] }],
    });

    await expect(send("takeAttendance", {})).resolves.toMatchObject({ status: 400 });
    await expect(send("takeAttendance", {}, "not-a-key")).resolves.toMatchObject({ status: 400 });
    await expect(send("closeEverything", {})).resolves.toMatchObject({ status: NOT_THERE });
  });

  it("asks for the second step before what's private, and answers after it", async () => {
    const { personId } = world.home;
    await world.signIn("principal");
    const asked = await send("seeCustody", { personId });

    expect(asked).toMatchObject({ body: { error: { code: "SECOND_STEP_NEEDED" } }, status: 428 });

    // `as` is past it.
    await expect(
      world.as("principal", () => send("seeCustody", { personId })),
    ).resolves.toMatchObject({ status: 200 });
  });

  it("says a plan is over, and still opens what's there", async () => {
    const school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [["Ana", "Sol"]], subjects: ["math"] }],
    });

    await prisma.subscription.updateMany({
      data: { periodEnd: new Date(Date.now() - 40 * MS_PER_DAY) },
      where: { referenceId: school.schoolId },
    });

    const classId = school.classId("6A");

    await expect(send("seeClass", { classId })).resolves.toMatchObject({ status: 200 });

    await expect(
      send("saveNote", {
        familySees: false,
        kind: "praise",
        personId: school.personId(["Ana", "Sol"]),
        words: "Helped a friend",
      }),
    ).resolves.toMatchObject({ body: { error: { code: "PLAN_ENDED" } }, status: 402 });
  });
});

const NAMES = Array.from({ length: 30 }, (_, index) => [`Student${index + 1}`, "Moss"] as const);
const TEACHER = { name: ["Hana", "Katz"], place: { inClass: "6A" }, role: "teacher" } as const;

/** A class's attendance taken with no signal, and what the school hears of it the next morning. */
describe("a class of 30 with no signal", () => {
  let school: Awaited<ReturnType<typeof makeOneSchool>>;
  let teacher: Awaited<ReturnType<typeof userFixture>>;
  let yesterday: string;

  beforeEach(async () => {
    // A Wednesday morning in the school's own year. Only the clock moves.
    vi.useFakeTimers({ now: new Date("2026-09-16T14:00:00.000Z"), toFake: ["Date"] });

    yesterday = addIsoDays({
      day: getIsoDay({ now: new Date(), timeZone: "America/Chicago" }),
      days: -1,
    });

    teacher = await userFixture({ name: "Hana Katz" });

    school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: NAMES, subjects: ["math"] }],
      staff: [{ ...TEACHER, email: teacher.email }],
    });

    await signInToSchool(teacher);
    return () => vi.useRealTimers();
  });

  async function openRoll() {
    const { body } = await send("seeRoll", {
      classId: school.classId("6A"),
      day: yesterday,
      slot: 1,
    });

    return z
      .object({
        data: z.object({
          revision: z.int(),
          seenBy: z.string(),
          students: z.array(z.object({ enrollmentId: z.string() })),
        }),
      })
      .parse(body).data;
  }

  async function fillRoll(code: string) {
    const { revision, seenBy, students } = await openRoll();
    const [first, second] = students;

    expect(students).toHaveLength(30);

    return {
      by: seenBy,
      classId: school.classId("6A"),
      classSubjectId: null,
      day: yesterday,
      marks: [first, second].map((student) => ({ code, enrollmentId: student?.enrollmentId })),
      seen: { marks: [], revision, students: students.map((student) => student.enrollmentId) },
      slot: 1,
      takenAt: new Date().toISOString(),
    };
  }

  const countRows = () =>
    school.within(async (db) => ({
      marks: await db.attendanceMark.count(),
      rolls: await db.attendanceRoll.count(),
      said: await db.schoolHistory.count({ where: { capability: "takeAttendance" } }),
    }));

  it("is saved once, however often and at once it's sent", async () => {
    const input = await fillRoll("unexcused");
    const key = randomUUID();

    const together = await Promise.all(
      Array.from({ length: 3 }, () => send("takeAttendance", input, key)),
    );

    const later = await send("takeAttendance", input, key);
    const [first] = together;

    expect(first).toMatchObject({ body: { data: { here: 28, of: 30 } }, status: 200 });
    expect([...together, later]).toStrictEqual([first, first, first, first]);
    await expect(countRows()).resolves.toStrictEqual({ marks: 2, rolls: 1, said: 1 });

    // The same key for something else isn't that change.
    await expect(send("takeAttendance", { ...input, marks: [] }, key)).resolves.toMatchObject({
      body: { error: { details: { reason: "alreadySent" } } },
      status: 409,
    });
  });

  it("says what's there now when the office was first", async () => {
    const late = await fillRoll("unexcused");
    await school.signIn();
    const { seenBy } = await openRoll();
    await send("takeAttendance", { ...late, by: seenBy, marks: [] }, randomUUID());

    await send(
      "takeAttendance",
      {
        ...late,
        by: seenBy,
        marks: late.marks.map((mark) => ({ ...mark, code: "excused" })),
        seen: { ...late.seen, revision: 1 },
      },
      randomUUID(),
    );

    await signInToSchool(teacher);
    const met = await send("takeAttendance", late, randomUUID());

    expect(met.status).toBe(409);

    expect(met.body).toMatchObject({
      error: { code: "REFUSED", details: { now: { takenBy: "Paula Nadar" }, reason: "changed" } },
    });
  });

  it("waits for the office once its teacher has left, and is kept once", async () => {
    const input = await fillRoll("unexcused");
    const key = randomUUID();

    await school.within((db) =>
      db.schoolRole.updateMany({
        data: { endsAt: new Date(Date.now() - 1000) },
        where: { personId: input.by },
      }),
    );

    const answers = await Promise.all([1, 2].map(() => send("takeAttendance", input, key)));

    expect(answers).toStrictEqual([
      { body: { held: true }, status: 202 },
      { body: { held: true }, status: 202 },
    ]);

    await expect(countRows()).resolves.toStrictEqual({ marks: 0, rolls: 0, said: 0 });

    await expect(
      school.within((db) => db.schoolReceipt.count({ where: { key, outcome: "held" } })),
    ).resolves.toBe(1);
  });
});
