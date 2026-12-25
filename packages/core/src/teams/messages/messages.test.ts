import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { cookies } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { actWhileDeciding } from "../_test-utils/act-while";
import { get } from "../_test-utils/ask-teams";
import { startPaying } from "../_test-utils/paying-team";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { digestToken } from "../joining/tokens";
import { pickLanguage } from "../people/pick-language";
import { changeWorkingHours } from "./change-working-hours";
import { oweMessage, oweMessages } from "./owe-message";
import { listDueMessages, returnMessage, takeMessage } from "./send-messages";

const WORKING = new Date("2026-06-03T14:00:00Z");
const NIGHT = new Date("2026-06-04T03:00:00Z");
const MORNING = new Date("2026-06-04T13:00:00Z");

async function readMessages(world: Awaited<ReturnType<typeof makeTeamsWorld>>) {
  return world.db.teamsMessage.findMany({ orderBy: { notBefore: "asc" } });
}

describe("messages of a company", () => {
  it("owes one of a kind and subject a day, however many times it's asked, and only to who works there", async () => {
    const world = await makeTeamsWorld();
    const { former, nina, waiting } = world.people;
    const about = randomUUID();

    await Promise.all(
      [1, 2, 3].map(() =>
        prisma.$transaction((tx) =>
          oweMessages(tx, {
            about,
            kind: "approved",
            notBefore: NIGHT,
            personIds: [nina.id, former.id, waiting.id],
          }),
        ),
      ),
    );

    const messages = await readMessages(world);

    expect(messages.map(({ notBefore, personId }) => ({ notBefore, personId }))).toStrictEqual([
      { notBefore: MORNING, personId: nina.id },
    ]);
  });

  it("goes by the clock of whoever gets it, and waits until they're back", async () => {
    const world = await makeTeamsWorld();
    const { marcus, nina } = world.people;

    await Promise.all([
      world.db.teamsPerson.updateMany({
        data: { timeZone: "America/Sao_Paulo" },
        where: { id: nina.id },
      }),
      world.db.teamsPerson.updateMany({
        data: { awayFrom: new Date("2026-06-01"), awayUntil: new Date("2026-06-08") },
        where: { id: marcus.id },
      }),
    ]);

    await prisma.$transaction((tx) =>
      oweMessages(tx, {
        about: "x",
        kind: "approved",
        notBefore: NIGHT,
        personIds: [nina.id, marcus.id],
      }),
    );

    const messages = await readMessages(world);

    expect(messages.map(({ notBefore }) => notBefore)).toStrictEqual([
      new Date("2026-06-04T12:00:00Z"),
      new Date("2026-06-08T13:00:00Z"),
    ]);
  });

  it("goes by where they last saved something from, unless their browser hides it", async () => {
    const world = await makeTeamsWorld();
    const settle = runDeferredWork();

    const zoneAfter = async (as: "maya" | "nina", zone: string) => {
      vi.mocked(cookies).mockResolvedValue(new Map([["tz", { name: "tz", value: zone }]]) as never);

      await (as === "nina"
        ? get(world, { as, capability: pickLanguage, sent: { language: "en" } })
        : get(world, { as, capability: changeWorkingHours, sent: { groupId: null, hours: null } }));

      await settle();

      const { timeZone } = await world.db.teamsPerson.findFirstOrThrow({
        where: { id: world.people[as].id },
      });

      return timeZone;
    };

    await expect(zoneAfter("nina", "America/Los_Angeles")).resolves.toBe("America/Los_Angeles");
    await expect(zoneAfter("nina", "UTC")).resolves.toBe("America/Los_Angeles");
    await expect(zoneAfter("nina", "Mars/Base")).resolves.toBe("America/Los_Angeles");
    await expect(zoneAfter("nina", "America/New_York")).resolves.toBeNull();
    await expect(zoneAfter("maya", "Europe/London")).resolves.toBe("Europe/London");
  });

  it("is taken once by runs that overlap, and comes back when the mail service refuses it", async () => {
    const world = await makeTeamsWorld();
    const { maya, nina } = world.people;

    await prisma.$transaction((tx) =>
      oweMessage(tx, { about: maya.id, kind: "approved", notBefore: WORKING, personId: nina.id }),
    );

    const [message] = await readMessages(world);
    const id = message?.id ?? "";

    await expect(listDueMessages(WORKING)).resolves.toContain(id);

    const taken = await Promise.all([1, 2, 3].map(() => takeMessage({ id, now: WORKING })));

    expect(taken.filter(Boolean)).toStrictEqual([
      expect.objectContaining({
        facts: { by: "Maya Torres" },
        kind: "approved",
        locale: "en",
        to: "nina.park@finch.example",
      }),
    ]);

    await returnMessage({ id, now: WORKING });

    await expect(takeMessage({ id, now: MORNING })).resolves.toMatchObject({ id });
  });

  it("says nothing to somebody who left, outside their hours or once it isn't true anymore", async () => {
    const world = await makeTeamsWorld();
    const { maya, nina, noah } = world.people;

    await prisma.$transaction(async (tx) => {
      await oweMessage(tx, { about: "x", kind: "approved", notBefore: WORKING, personId: nina.id });
      await oweMessage(tx, { about: "x", kind: "asked", notBefore: WORKING, personId: maya.id });
      await oweMessage(tx, { about: "x", kind: "invite", notBefore: WORKING, personId: noah.id });
    });

    await world.db.teamsPerson.updateMany({
      data: { leftOn: new Date("2026-06-02") },
      where: { id: nina.id },
    });

    const messages = await readMessages(world);
    const ofMaya = messages.find(({ personId }) => personId === maya.id)?.id ?? "";

    await expect(takeMessage({ id: ofMaya, now: NIGHT })).resolves.toBeNull();

    const taken = await Promise.all(messages.map(({ id }) => takeMessage({ id, now: MORNING })));

    expect(taken.filter(Boolean)).toStrictEqual([
      expect.objectContaining({ facts: { names: ["Grace Osei"] }, id: ofMaya }),
    ]);

    await expect(readMessages(world)).resolves.toHaveLength(1);
  });

  it("invites with a link only the email has, naming who to turn to and what comes first", async () => {
    const world = await makeTeamsWorld();
    const { marcus, maya, nina } = world.people;

    await world.db.teamsPerson.updateMany({
      data: { buddyId: nina.id, userId: null },
      where: { id: marcus.id },
    });

    await prisma.$transaction((tx) =>
      oweMessage(tx, { about: maya.id, kind: "invite", notBefore: WORKING, personId: marcus.id }),
    );

    const [message] = await readMessages(world);
    const taken = await takeMessage({ id: message?.id ?? "", now: WORKING });

    expect(taken?.facts).toStrictEqual({
      buddy: "Nina Park",
      first: "Refunds after 30 days",
      from: "Maya Torres",
      lead: "Leo Martins",
      path: expect.stringMatching(/^\/i\/[\w-]{43}$/u),
    });

    const person = await world.db.teamsPerson.findFirst({ where: { id: marcus.id } });
    const token = taken?.kind === "invite" ? taken.facts.path.slice("/i/".length) : "";

    expect(person).toMatchObject({
      inviteDigest: digestToken(token),
      inviteEndsAt: new Date("2026-06-17T14:00:00Z"),
      inviteUsedAt: null,
    });
  });

  it("sends no key to an email being put right while it leaves", async () => {
    const world = await makeTeamsWorld();
    const { marcus } = world.people;
    await world.db.teamsPerson.updateMany({ data: { userId: null }, where: { id: marcus.id } });

    await prisma.$transaction((tx) =>
      oweMessage(tx, { about: "x", kind: "invite", notBefore: WORKING, personId: marcus.id }),
    );

    const [message] = await readMessages(world);

    const taken = await actWhileDeciding({
      act: () => takeMessage({ id: message?.id ?? "", now: WORKING }),
      decide: ({ db }) =>
        db.teamsPerson.updateMany({
          data: { email: "marcus.right@finch.example" },
          where: { id: marcus.id },
        }),
      organizationId: world.organizationId,
    });

    expect(taken).toBeNull();

    await expect(readMessages(world)).resolves.toStrictEqual([]);

    await expect(
      world.db.teamsPerson.count({ where: { id: marcus.id, inviteDigest: { not: null } } }),
    ).resolves.toBe(0);
  });

  it("names nobody who waits to somebody who stopped running it before the message left", async () => {
    const world = await makeTeamsWorld();
    const { maya } = world.people;

    await prisma.$transaction((tx) =>
      oweMessage(tx, { about: "join", kind: "asked", notBefore: WORKING, personId: maya.id }),
    );

    await world.db.teamsPerson.updateMany({ data: { role: "learns" }, where: { id: maya.id } });

    const [message] = await readMessages(world);

    await expect(takeMessage({ id: message?.id ?? "", now: WORKING })).resolves.toBeNull();
    await expect(readMessages(world)).resolves.toStrictEqual([]);
  });

  // The guard on second connections sees only what a test sends, so each kind about money leaves here.
  it.each([
    { about: "ceilingReached", facts: { state: "reached" }, isPaid: true, kind: "ceiling" },
    { about: "paymentFailed", facts: { what: "paymentFailed" }, isPaid: true, kind: "bill" },
    { about: "maya", facts: { from: "Maya Torres" }, isPaid: false, kind: "askedToPay" },
  ] as const)(
    "reads what $kind says on the connection that sends it",
    async ({ about, facts, isPaid, kind }) => {
      const world = await makeTeamsWorld({ isPaid: false });
      const { maya, victor } = world.people;

      if (isPaid) {
        const { id } = await startPaying(world);
        await prisma.subscription.update({ data: { status: "past_due" }, where: { id } });

        await prisma.brandPeriod.updateMany({
          data: { pausedAt: new Date("2999-01-01"), settledMicros: 500_000_000n },
          where: { organizationId: world.organizationId },
        });
      }

      await prisma.$transaction((tx) =>
        oweMessage(tx, {
          about: kind === "askedToPay" ? maya.id : about,
          kind,
          personId: victor.id,
        }),
      );

      const [message] = await readMessages(world);

      await expect(
        takeMessage({ id: message?.id ?? "", now: message?.notBefore ?? new Date() }),
      ).resolves.toMatchObject({ facts, kind });
    },
  );

  it("still counts whoever has a leave ahead, and not whoever is on it", async () => {
    const world = await makeTeamsWorld();
    const { leo, marcus, nina } = world.people;
    const monday = "2026-06-01";

    const { id: assignmentId } = await world.db.teamsAssignment.create({
      data: { kind: "task", words: "Read the new price list" },
    });

    await world.db.teamsWork.create({
      data: { assignmentId, dueOn: new Date("2026-06-05"), kind: "task", personId: nina.id },
    });

    const takeWith = async (awayFrom: string) => {
      await world.db.teamsPerson.updateMany({
        data: { awayFrom: new Date(awayFrom), buddyId: marcus.id },
        where: { id: nina.id },
      });

      await prisma.$transaction(async (tx) => {
        const week = { notBefore: WORKING };
        await oweMessage(tx, { ...week, about: monday, kind: "leadWeek", personId: leo.id });
        await oweMessage(tx, { ...week, about: nina.id, kind: "buddy", personId: marcus.id });
      });

      const messages = await world.db.teamsMessage.findMany({
        orderBy: { kind: "asc" },
        where: { sentAt: null },
      });

      const taken = await Promise.all(messages.map(({ id }) => takeMessage({ id, now: WORKING })));
      await world.db.teamsMessage.deleteMany({ where: {} });
      return JSON.stringify(taken.map((message) => message?.facts ?? null));
    };

    const ahead = await takeWith("2026-07-01");

    expect(ahead).toContain("Read the new price list");
    expect(ahead).toContain("Nina Park");

    const now = await takeWith("2026-06-02");

    expect(now).not.toContain("Read the new price list");
    expect(now).not.toContain("Nina Park");
  });

  it("names to a lead only who waits for their own team, and nobody once they lost it", async () => {
    const world = await makeTeamsWorld();
    const { elena, leo, waiting } = world.people;
    const groupId = world.groupId("Support");

    await world.db.teamsGroupPerson.create({
      data: { groupId, joinedOn: WORKING, personId: waiting.id },
    });

    const owe = (about: string) =>
      prisma.$transaction((tx) =>
        oweMessages(tx, {
          about,
          kind: "asked",
          notBefore: WORKING,
          personIds: [leo.id, elena.id],
        }),
      );

    const take = async () => {
      const messages = await readMessages(world);
      const taken = await Promise.all(messages.map(({ id }) => takeMessage({ id, now: WORKING })));
      return taken.filter((message) => message !== null).map(({ facts, to }) => ({ facts, to }));
    };

    await owe("before");

    await expect(take()).resolves.toStrictEqual([
      { facts: { names: ["Grace Osei"] }, to: "leo.martins@finch.example" },
    ]);

    await owe("after");

    await world.db.teamsGroupPerson.updateMany({
      data: { leads: false },
      where: { groupId, personId: leo.id },
    });

    await expect(take()).resolves.toStrictEqual([]);
  });
});
