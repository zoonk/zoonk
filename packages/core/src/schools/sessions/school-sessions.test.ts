import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { headers } from "next/headers";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { addSchoolSession } from "../_test-utils/school-session";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { signInToSchool, signOutOfSchool } from "../_test-utils/sign-in";
import { defineSchoolList } from "../access/define-school-capability";
import { askSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { endEverySession, endSchoolSession, purgeEndedSchoolSessions } from "./end-school-session";
import { SCHOOL_SESSION_COOKIE, digestToken } from "./school-session-token";
import {
  type StartedSchoolSession,
  startFamilySession,
  startStudentSession,
} from "./start-school-session";

const DAY_MS = 86_400_000;

const listChildren = defineSchoolList({
  area: "people",
  audiences: ["family", "student"],
  from: () => "everySchool",
  input: z.strictObject({}),
  name: "listChildren",
  output: z.array(z.object({ id: z.string() })),
  run: ({ reach }) => reach.schoolPeople.findMany({ columns: { id: true } }),
});

/** Sends the session back the way a browser does. */
function carry(started: StartedSchoolSession): string {
  if (started.status !== "ready") {
    throw new Error(`No session: ${started.status}`);
  }

  vi.mocked(headers).mockResolvedValue(
    new Headers({ cookie: `other=1; ${SCHOOL_SESSION_COOKIE}=${started.token}` }),
  );

  return started.token;
}

async function addCard({ enrollmentId, schoolId }: { enrollmentId: string; schoolId: string }) {
  const key = await workInSchool(schoolId, ({ db: client }) =>
    client
      .insert(tables.schoolKeys)
      .values({ digest: randomUUID(), enrollmentId, kind: "card" })
      .returning()
      .then(foundRow),
  );

  return key?.id ?? "";
}

async function addContact(personId: string, schoolId: string) {
  const contact = await workInSchool(schoolId, ({ db: client }) =>
    client
      .insert(tables.contacts)
      .values({ address: `+1555${Date.now()}`, channel: "text", personId })
      .returning()
      .then(foundRow),
  );

  return contact?.id ?? "";
}

describe("a student's and a family's session", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();
  }, 60_000);

  beforeEach(() => {
    signOutOfSchool();
  });

  async function startStudent({ isSharedDevice = true } = {}) {
    const { home } = world;
    const keyId = await addCard(home);

    const started = await startStudentSession({
      isSharedDevice,
      keyId,
      personId: home.personId,
      schoolId: home.schoolId,
    });

    return { keyId, started };
  }

  it("lasts the school's own day on a shared device, and 30 days on theirs", async () => {
    const [shared, own] = [await startStudent(), await startStudent({ isSharedDevice: false })];

    const ends = [shared, own].map(({ started }) =>
      started.status === "ready" ? started.endsAt : new Date(0),
    );

    const [sharedEnds = new Date(0), ownEnds = new Date(0)] = ends;

    const local = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Chicago",
    });

    expect(local.format(sharedEnds)).toMatch(/^(?:00|24):00$/u);
    expect(sharedEnds.getTime() - Date.now()).toBeLessThanOrEqual(DAY_MS);
    expect(Math.round((ownEnds.getTime() - Date.now()) / DAY_MS)).toBe(30);
  });

  it("is kept only as a digest, and ends with the card that opened it", async () => {
    const { keyId, started } = await startStudent();
    const token = carry(started);

    await expect(askSchool(listChildren, {})).resolves.toStrictEqual({
      data: [{ id: world.home.personId }],
      status: "ready",
    });

    await expect(
      db.$count(tables.schoolSessions, eq(tables.schoolSessions.tokenDigest, token)),
    ).resolves.toBe(0);

    await workInSchool(world.home.schoolId, ({ db: client }) =>
      client.delete(tables.schoolSessions).where(eq(tables.schoolSessions.keyId, keyId)),
    );

    await expect(askSchool(listChildren, {})).resolves.toStrictEqual({ status: "signedOut" });
  });

  it("ends when the child signs out, and leaves the next one nothing", async () => {
    const { started } = await startStudent();
    const token = carry(started);
    await endSchoolSession();

    await expect(askSchool(listChildren, {})).resolves.toStrictEqual({ status: "signedOut" });

    await expect(
      db.$count(tables.schoolSessions, eq(tables.schoolSessions.tokenDigest, digestToken(token))),
    ).resolves.toBe(0);
  });

  it("ends on every device of whoever says so, and on nobody else's", async () => {
    const { started: lost } = await startStudent();
    const { started: kept } = await startStudent();

    const [classmateId = ""] = world.others.classmate.ids;
    const other = await addSchoolSession({ personId: classmateId, schoolId: world.home.schoolId });

    carry(kept);

    await expect(endEverySession()).resolves.toBe(true);

    await expect(askSchool(listChildren, {})).resolves.toStrictEqual({ status: "signedOut" });

    carry(lost);

    await expect(askSchool(listChildren, {})).resolves.toStrictEqual({ status: "signedOut" });
    await expect(endEverySession()).resolves.toBe(false);

    await expect(
      db.$count(tables.schoolSessions, eq(tables.schoolSessions.tokenDigest, digestToken(other))),
    ).resolves.toBe(1);
  });

  it("isn't made while an adult is signed in, or for a child who isn't in a class", async () => {
    const { home, homeElsewhere } = world;
    const { principal } = world.accounts;
    await signInToSchool(principal);

    await expect(startStudent()).resolves.toMatchObject({
      started: { name: principal.name, status: "adultSignedIn" },
    });

    signOutOfSchool();
    const keyId = await addCard(homeElsewhere);

    await workInSchool(home.schoolId, ({ db: client }) =>
      client
        .update(tables.enrollments)
        .set({ endsOn: new Date("2026-01-01") })
        .where(eq(tables.enrollments.id, homeElsewhere.enrollmentId)),
    );

    await expect(
      startStudentSession({
        isSharedDevice: true,
        keyId,
        personId: homeElsewhere.personId,
        schoolId: home.schoolId,
      }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("of a family grows only by what the device proves, one school at a time", async () => {
    const { home, stranger } = world;

    const [mother, father] = await Promise.all(
      [home, stranger].map(({ personId, schoolId }) =>
        workInSchool(schoolId, ({ db: client }) =>
          client.query.guardians
            .findFirst({ where: { childId: personId, maySee: true } })
            .then(foundRow),
        ),
      ),
    );

    const first = await startFamilySession([
      {
        contactId: await addContact(mother?.adultId ?? "", home.schoolId),
        schoolId: home.schoolId,
      },
    ]);

    const token = carry(first);

    await expect(askSchool(listChildren, {})).resolves.toStrictEqual({
      data: [{ id: home.personId }],
      status: "ready",
    });

    const contactId = await addContact(father?.adultId ?? "", stranger.schoolId);
    const second = await startFamilySession([{ contactId, schoolId: stranger.schoolId }]);

    // Whoever knew the first token, planted or stolen, learns nothing of what's proven after it.
    await expect(askSchool(listChildren, {})).resolves.toStrictEqual({ status: "signedOut" });

    expect(carry(second)).not.toBe(token);

    const both = await askSchool(listChildren, {});

    expect(new Set(both.status === "ready" ? both.data.map(({ id }) => id) : [])).toStrictEqual(
      new Set([home.personId, stranger.personId]),
    );

    // The office takes the number out, and that school is gone from the device at once.
    await workInSchool(stranger.schoolId, ({ db: client }) =>
      client
        .delete(tables.contacts)
        .where(eq(tables.contacts.id, contactId))
        .returning()
        .then(foundRow),
    );

    await expect(askSchool(listChildren, {})).resolves.toStrictEqual({
      data: [{ id: home.personId }],
      status: "ready",
    });
  });

  it("never adds a family to a child's token", async () => {
    const { home } = world;
    const { started } = await startStudent();
    const child = carry(started);

    const mother = await workInSchool(home.schoolId, ({ db: client }) =>
      client.query.guardians
        .findFirst({ where: { childId: home.personId, maySee: true } })
        .then(foundRow),
    );

    const family = await startFamilySession([
      {
        contactId: await addContact(mother?.adultId ?? "", home.schoolId),
        schoolId: home.schoolId,
      },
    ]);

    expect(family).toMatchObject({ status: "ready" });

    await expect(
      db.query.schoolSessions.findMany({
        columns: { kind: true },
        where: { tokenDigest: digestToken(child) },
      }),
    ).resolves.toStrictEqual([{ kind: "student" }]);
  });

  it("past its end opens nothing, and is swept", async () => {
    const { started } = await startStudent();
    const token = carry(started);
    const tokenDigest = digestToken(token);
    const endsAt = new Date("2001-01-01");

    await db
      .update(tables.schoolSessions)
      .set({ endsAt })
      .where(eq(tables.schoolSessions.tokenDigest, tokenDigest));

    await expect(askSchool(listChildren, {})).resolves.toStrictEqual({ status: "signedOut" });

    await purgeEndedSchoolSessions(new Date("2001-01-02"));

    await expect(
      db.$count(tables.schoolSessions, eq(tables.schoolSessions.tokenDigest, tokenDigest)),
    ).resolves.toBe(0);
  });
});
