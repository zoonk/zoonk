import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { headers } from "next/headers";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { signInToSchool, signOutOfSchool } from "../_test-utils/sign-in";
import { defineSchoolList, defineSchoolRead } from "../access/define-school-capability";
import { askSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { makeDeliveryLink, readDeliveryLink } from "./delivery-link";
import { endSchoolSession, purgeEndedSchoolSessions } from "./end-school-session";
import { SCHOOL_SESSION_COOKIE, digestToken } from "./school-session-token";
import {
  type StartedSchoolSession,
  startFamilySession,
  startLinkSession,
  startStudentSession,
} from "./start-school-session";

const DAY_MS = 86_400_000;

const seeMessage = defineSchoolRead({
  area: "messages",
  audiences: ["family", "staff"],
  input: z.strictObject({ deliveryId: z.string() }),
  name: "seeMessage",
  output: z.object({ words: z.string() }),
  run: async ({ db }, { deliveryId }) => {
    const delivery = await db.messageDelivery.findUniqueOrThrow({
      include: { message: true },
      where: { id: deliveryId },
    });

    return { words: delivery.message.words };
  },
  target: ({ deliveryId }) => ({ delivery: deliveryId }),
});

const listChildren = defineSchoolList({
  area: "people",
  audiences: ["family", "student"],
  from: () => "everySchool",
  input: z.strictObject({}),
  name: "listChildren",
  output: z.array(z.object({ id: z.string() })),
  run: ({ reach }) => reach.schoolPerson.findMany({ select: { id: true } }),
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
  const key = await workInSchool(schoolId, ({ db }) =>
    db.schoolKey.create({ data: { digest: randomUUID(), enrollmentId, kind: "card" } }),
  );

  return key?.id ?? "";
}

async function addContact(personId: string, schoolId: string) {
  const contact = await workInSchool(schoolId, ({ db }) =>
    db.contact.create({ data: { address: `+1555${Date.now()}`, channel: "text", personId } }),
  );

  return contact?.id ?? "";
}

describe("a student's and a family's session", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();
  });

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

    await expect(prisma.schoolSession.count({ where: { tokenDigest: token } })).resolves.toBe(0);

    await workInSchool(world.home.schoolId, ({ db }) =>
      db.schoolSession.deleteMany({ where: { keyId } }),
    );

    await expect(askSchool(listChildren, {})).resolves.toStrictEqual({ status: "signedOut" });
  });

  it("ends when the child signs out, and leaves the next one nothing", async () => {
    const { started } = await startStudent();
    const token = carry(started);
    await endSchoolSession();

    await expect(askSchool(listChildren, {})).resolves.toStrictEqual({ status: "signedOut" });

    await expect(
      prisma.schoolSession.count({ where: { tokenDigest: digestToken(token) } }),
    ).resolves.toBe(0);
  });

  it("isn't made while an adult is signed in, or for a child who isn't in a class", async () => {
    const { home, homeElsewhere } = world;
    await signInToSchool(world.accounts.principal);

    await expect(startStudent()).resolves.toMatchObject({ started: { status: "adultSignedIn" } });

    signOutOfSchool();
    const keyId = await addCard(homeElsewhere);

    await workInSchool(home.schoolId, ({ db }) =>
      db.enrollment.updateMany({
        data: { endsOn: new Date("2026-01-01") },
        where: { id: homeElsewhere.enrollmentId },
      }),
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

  it("from a message's link opens that message, and nothing else of the child or the school", async () => {
    const { deliveryId, home } = world;
    const link = makeDeliveryLink({ deliveryId, schoolId: home.schoolId });
    carry(await startLinkSession(link));

    await expect(askSchool(seeMessage, { deliveryId })).resolves.toStrictEqual({
      data: { words: "Is Ava coming today?" },
      status: "ready",
    });

    await expect(askSchool(listChildren, {})).resolves.toStrictEqual({ data: [], status: "ready" });

    const other = await workInSchool(home.schoolId, async ({ db }) => {
      const delivery = await db.messageDelivery.findUniqueOrThrow({ where: { id: deliveryId } });

      return db.messageDelivery.create({
        data: {
          message: { create: { aboutId: home.personId, language: "en", words: "Her marks" } },
          person: { connect: { id: delivery.personId } },
        },
      });
    });

    await expect(askSchool(seeMessage, { deliveryId: other?.id ?? "" })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("from a link opens nothing once custody ended, and no link can be made up", async () => {
    const { deliveryId, home } = world;
    const link = makeDeliveryLink({ deliveryId, schoolId: home.schoolId });
    const [ids = "", signature = ""] = link.split(".");
    carry(await startLinkSession(link));

    const custody = (maySee: boolean) =>
      workInSchool(home.schoolId, ({ db }) =>
        db.guardian.updateMany({
          data: { getsMessages: maySee, maySee },
          where: { adult: { deliveries: { some: { id: deliveryId } } } },
        }),
      );

    await custody(false);

    await expect(askSchool(seeMessage, { deliveryId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await custody(true);

    const other = makeDeliveryLink({ deliveryId: randomUUID(), schoolId: home.schoolId });

    expect(readDeliveryLink(link)).toStrictEqual({ deliveryId, schoolId: home.schoolId });
    expect(readDeliveryLink(`${other.split(".")[0]}.${signature}`)).toBeNull();
    expect(readDeliveryLink(ids)).toBeNull();
    expect(readDeliveryLink("")).toBeNull();
  });

  it("of a family grows only by what the device proves, one school at a time", async () => {
    const { deliveryId, home, stranger } = world;

    const [mother, father] = await Promise.all(
      [home, stranger].map(({ personId, schoolId }) =>
        workInSchool(schoolId, ({ db }) =>
          db.guardian.findFirstOrThrow({ where: { childId: personId, maySee: true } }),
        ),
      ),
    );

    const first = await startFamilySession({
      contactId: await addContact(mother?.adultId ?? "", home.schoolId),
      schoolId: home.schoolId,
    });

    const token = carry(first);

    await expect(askSchool(listChildren, {})).resolves.toStrictEqual({
      data: [{ id: home.personId }],
      status: "ready",
    });

    const contactId = await addContact(father?.adultId ?? "", stranger.schoolId);
    const second = await startFamilySession({ contactId, schoolId: stranger.schoolId });

    // Whoever knew the first token, planted or stolen, learns nothing of what's proven after it.
    await expect(askSchool(listChildren, {})).resolves.toStrictEqual({ status: "signedOut" });

    expect(carry(second)).not.toBe(token);

    const both = await askSchool(listChildren, {});

    expect(new Set(both.status === "ready" ? both.data.map(({ id }) => id) : [])).toStrictEqual(
      new Set([home.personId, stranger.personId]),
    );

    // Opening a link afterwards never takes back what the phone proved.
    carry(await startLinkSession(makeDeliveryLink({ deliveryId, schoolId: home.schoolId })));

    await expect(askSchool(listChildren, {})).resolves.toMatchObject({ data: { length: 2 } });

    // The office takes the number out, and that school is gone from the device at once.
    await workInSchool(stranger.schoolId, ({ db }) =>
      db.contact.delete({ where: { id: contactId } }),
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
    const link = makeDeliveryLink({ deliveryId: world.deliveryId, schoolId: home.schoolId });
    const family = await startLinkSession(link);

    expect(family).toMatchObject({ status: "ready" });

    await expect(
      prisma.schoolSession.findMany({
        select: { kind: true },
        where: { tokenDigest: digestToken(child) },
      }),
    ).resolves.toStrictEqual([{ kind: "student" }]);
  });

  it("past its end opens nothing, and is swept", async () => {
    const { started } = await startStudent();
    const token = carry(started);
    const tokenDigest = digestToken(token);
    const endsAt = new Date("2001-01-01");
    await prisma.schoolSession.updateMany({ data: { endsAt }, where: { tokenDigest } });

    await expect(askSchool(listChildren, {})).resolves.toStrictEqual({ status: "signedOut" });

    await purgeEndedSchoolSessions(new Date("2001-01-02"));

    await expect(prisma.schoolSession.count({ where: { tokenDigest } })).resolves.toBe(0);
  });
});
