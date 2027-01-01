import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { DAYS_PER_WEEK, MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { cookies } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { actWhileDeciding } from "../_test-utils/act-while";
import { get } from "../_test-utils/ask-teams";
import { failCard } from "../_test-utils/fail-card";
import { startPaying } from "../_test-utils/paying-team";
import { signedInAs } from "../_test-utils/sign-in";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { inviteNewEmails } from "../joining/_utils/invite-new-email";
import { readInvitation, sendNewInvitation } from "../joining/invitation";
import { NO_INVITATION, digestToken } from "../joining/tokens";
import { pickLanguage } from "../people/pick-language";
import { seeHeldInvitations, sendInvitations } from "../people/send-invitations";
import { changeWorkingHours } from "./change-working-hours";
import { FIRST_DAY_CAME, oweMessage, oweMessages } from "./owe-message";
import { toNudgeAbout } from "./read-work-messages";
import { listDueMessages, returnMessage, takeMessage } from "./send-messages";
import { FIRST_INVITATION } from "./way-in";

const WORKING = new Date("2026-06-03T14:00:00Z");
const NIGHT = new Date("2026-06-04T03:00:00Z");
const MORNING = new Date("2026-06-04T13:00:00Z");

async function readMessages(world: Awaited<ReturnType<typeof makeTeamsWorld>>) {
  return world.db.query.teamsMessages.findMany({ orderBy: { notBefore: "asc" } });
}

const openLink = (token = "") => signedInAs(null, () => readInvitation(token));
const askForAnother = (token = "") => signedInAs(null, () => sendNewInvitation(token));

describe("messages of a company", () => {
  it("leaves at once, at any hour, when somebody waits on it, and never before work on a first day", async () => {
    const world = await makeTeamsWorld();
    const { nina, noah } = world.people;

    await db.transaction(async (tx) => {
      const owed = { kind: "approved", notBefore: NIGHT } as const;
      await oweMessage(tx, { ...owed, about: world.people.maya.id, personId: nina.id });
      await oweMessage(tx, { ...owed, about: FIRST_DAY_CAME, personId: noah.id });
    });

    const [now, ...later] = await readMessages(world);

    expect(now).toMatchObject({ notBefore: NIGHT, personId: nina.id });
    expect(later).toMatchObject([{ notBefore: MORNING, personId: noah.id }]);

    await expect(takeMessage({ id: now?.id ?? "", now: NIGHT })).resolves.toMatchObject({
      facts: { by: "Maya Torres" },
    });

    await expect(takeMessage({ id: later[0]?.id ?? "", now: NIGHT })).resolves.toBeNull();
  });

  it("owes one of a kind and subject a day, however many times it's asked, and only to who works there", async () => {
    const world = await makeTeamsWorld();
    const { former, nina, waiting } = world.people;
    const about = randomUUID();

    await Promise.all(
      [1, 2, 3].map(() =>
        db.transaction((tx) =>
          oweMessages(tx, {
            about,
            kind: "notice",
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
      world.db
        .update(tables.teamsPeople)
        .set({ timeZone: "America/Sao_Paulo" })
        .where(eq(tables.teamsPeople.id, nina.id)),
      world.db
        .update(tables.teamsPeople)
        .set({ awayFrom: new Date("2026-06-01"), awayUntil: new Date("2026-06-08") })
        .where(eq(tables.teamsPeople.id, marcus.id)),
    ]);

    await db.transaction((tx) =>
      oweMessages(tx, {
        about: "x",
        kind: "notice",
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

      const { timeZone } = foundRow(
        await world.db.query.teamsPeople.findFirst({ where: { id: world.people[as].id } }),
      );

      return timeZone;
    };

    await expect(zoneAfter("nina", "America/Los_Angeles")).resolves.toBe("America/Los_Angeles");
    await expect(zoneAfter("nina", "UTC")).resolves.toBe("America/Los_Angeles");
    await expect(zoneAfter("nina", "Mars/Base")).resolves.toBe("America/Los_Angeles");
    await expect(zoneAfter("nina", "America/New_York")).resolves.toBeNull();
    await expect(zoneAfter("maya", "Europe/London")).resolves.toBe("Europe/London");
  });

  it("leaves by new hours when it waited for the old ones, and one for a day keeps its day", async () => {
    const world = await makeTeamsWorld();
    const { maya, nina, noah } = world.people;
    const now = new Date();

    const isoDay = ((getDateInTimeZone({ date: now, timeZone: "UTC" }).getUTCDay() + 6) % 7) + 1;
    const always = { from: "00:00", to: "23:59" };

    const notToday = [1, 2, 3, 4, 5, 6, 7].filter(
      (day) => day !== isoDay && day !== (isoDay % 7) + 1,
    );

    await world.db
      .update(tables.teamsCompanies)
      .set({ timeZone: "UTC", workingHours: { days: notToday, ...always } });

    const nextWeek = new Date(now.getTime() + 7 * MS_PER_DAY);

    await db.transaction(async (tx) => {
      await oweMessage(tx, { about: "x", kind: "notice", personId: nina.id });

      await oweMessage(tx, {
        about: maya.id,
        kind: "notice",
        notBefore: nextWeek,
        personId: noah.id,
      });
    });

    const [held, later] = await readMessages(world);

    expect(held && held.notBefore > now).toBe(true);

    await get(world, {
      capability: changeWorkingHours,
      sent: { groupId: null, hours: { days: [1, 2, 3, 4, 5, 6, 7], ...always } },
    });

    const [first, second] = await readMessages(world);

    expect(first?.notBefore.getTime()).toBeLessThan(now.getTime() + MS_PER_DAY / 24);
    expect(second?.notBefore).toStrictEqual(later?.notBefore);
  });

  it("is taken once by runs that overlap, and comes back when the mail service refuses it", async () => {
    const world = await makeTeamsWorld();
    const { maya, nina } = world.people;

    await db.transaction((tx) =>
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
    const { nina, noah, victor } = world.people;

    await db.transaction(async (tx) => {
      const x = { about: "x", notBefore: WORKING };
      await oweMessage(tx, { ...x, kind: "approved", personId: nina.id });
      await oweMessage(tx, { ...x, kind: "nowOwns", personId: victor.id });
      await oweMessage(tx, { ...x, kind: "invite", personId: noah.id });
    });

    await world.db
      .update(tables.teamsPeople)
      .set({ leftOn: new Date("2026-06-02") })
      .where(eq(tables.teamsPeople.id, nina.id));

    const messages = await readMessages(world);
    const ofVictor = messages.find(({ personId }) => personId === victor.id)?.id ?? "";

    await expect(takeMessage({ id: ofVictor, now: NIGHT })).resolves.toBeNull();

    const taken = await Promise.all(messages.map(({ id }) => takeMessage({ id, now: MORNING })));

    expect(taken.filter(Boolean)).toStrictEqual([
      expect.objectContaining({ facts: { wasLeavingOn: null }, id: ofVictor }),
    ]);

    await expect(readMessages(world)).resolves.toHaveLength(1);
  });

  it("invites with a link only the email has, naming who to turn to and what comes first", async () => {
    const world = await makeTeamsWorld();
    const { marcus, maya, nina } = world.people;

    await world.db
      .update(tables.teamsPeople)
      .set({ buddyId: nina.id, userId: null })
      .where(eq(tables.teamsPeople.id, marcus.id));

    await db.transaction((tx) =>
      oweMessage(tx, { about: maya.id, kind: "invite", notBefore: WORKING, personId: marcus.id }),
    );

    const [message] = await readMessages(world);
    const taken = await takeMessage({ id: message?.id ?? "", now: WORKING });

    expect(taken?.facts).toStrictEqual({
      buddy: "Nina Park",
      from: "Maya Torres",
      lead: "Leo Martins",
      startsOn: null,
      waits: ["Refunds after 30 days"],
    });

    expect(taken?.wayIn).toMatch(/^\/i\/[\w-]{43}$/u);

    const person = await world.db.query.teamsPeople.findFirst({ where: { id: marcus.id } });
    const token = taken?.wayIn?.slice("/i/".length) ?? "";

    expect(person).toMatchObject({
      inviteDigest: digestToken(token),
      inviteEndsAt: new Date("2026-06-17T14:00:00Z"),
      inviteUsedAt: null,
    });
  });

  it("leaves one invitation of two in a minute, and trades the link it ended for one that works", async () => {
    const world = await makeTeamsWorld();
    const { marcus, maya } = world.people;

    await world.db
      .update(tables.teamsPeople)
      .set({ userId: null })
      .where(eq(tables.teamsPeople.id, marcus.id));

    const leave = async (now: Date) => {
      const due = await world.db.query.teamsMessages.findMany({
        where: { kind: "invite", sentAt: { isNull: true } },
      });

      const taken = await Promise.all(due.map(({ id }) => takeMessage({ id, now })));
      return taken.flatMap((message) => message?.wayIn?.slice("/i/".length) ?? []);
    };

    const owe = (about: string) =>
      db.transaction((tx) =>
        oweMessage(tx, { about, atAnyHour: true, kind: "invite", personId: marcus.id }),
      );

    await owe(FIRST_INVITATION);
    await owe(maya.id);
    const [first, ...others] = await leave(new Date());

    expect(others).toStrictEqual([]);

    await expect(openLink(first)).resolves.toMatchObject({ status: "ready" });

    // Asked for twice, it leaves once.
    await expect(Promise.all([askForAnother(first), askForAnother(first)])).resolves.toStrictEqual([
      true,
      true,
    ]);

    const [second, ...more] = await leave(new Date());

    expect(more).toStrictEqual([]);

    await expect(openLink(second)).resolves.toMatchObject({ status: "ready" });

    await expect(openLink(first)).resolves.toStrictEqual({
      isIn: false,
      isNewer: true,
      status: "old",
    });

    // Whoever holds one that went to a wrong email gets nothing, also once the right one was invited.
    await world.db
      .update(tables.teamsPeople)
      .set({ ...NO_INVITATION, email: "marcus.right@finch.example" })
      .where(eq(tables.teamsPeople.id, marcus.id));

    await db.transaction((tx) =>
      inviteNewEmails(tx, {
        about: "email",
        organizationId: world.organizationId,
        personIds: [marcus.id],
      }),
    );

    await expect(leave(new Date("2099-01-05T15:00:00Z"))).resolves.toHaveLength(1);
    await expect(openLink(first)).resolves.toStrictEqual({ status: "ended" });
    await expect(askForAnother(first)).resolves.toBe(false);
  });

  it("lets go of the invitations that wait for work hours when somebody presses", async () => {
    const world = await makeTeamsWorld();
    const { marcus, nina } = world.people;

    await world.db
      .update(tables.teamsPeople)
      .set({ userId: null })
      .where(matching.teamsPeople({ id: { in: [marcus.id, nina.id] } }));

    const inTwoDays = new Date(Date.now() + 2 * MS_PER_DAY).getUTCDay() || DAYS_PER_WEEK;

    await get(world, {
      capability: changeWorkingHours,
      sent: { groupId: null, hours: { days: [inTwoDays], from: "09:00", to: "17:00" } },
    });

    // One is owed already, and the other was added a moment ago.
    await db.transaction((tx) =>
      oweMessage(tx, { about: FIRST_INVITATION, kind: "invite", personId: marcus.id }),
    );

    await expect(get(world, { capability: seeHeldInvitations, sent: {} })).resolves.toMatchObject({
      count: 2,
      leavesAt: expect.any(Date),
    });

    await get(world, { capability: sendInvitations, sent: {} });

    const messages = await readMessages(world);
    const taken = await Promise.all(messages.map(({ id }) => takeMessage({ id, now: new Date() })));

    expect(taken.map((message) => message?.kind)).toStrictEqual(["invite", "invite"]);

    await expect(get(world, { capability: seeHeldInvitations, sent: {} })).resolves.toStrictEqual({
      count: 0,
      leavesAt: null,
    });
  });

  it("sends one email until somebody is in, and after it only what's new, with a way in", async () => {
    const world = await makeTeamsWorld();
    const { marcus, maya } = world.people;

    const { id: workId } = foundRow(
      await world.db.query.teamsWorks.findFirst({
        where: { doneOn: { isNull: true }, personId: marcus.id },
      }),
    );

    const isNews = () =>
      world.db
        .update(tables.teamsWorks)
        .set({ toldAt: null })
        .where(eq(tables.teamsWorks.id, workId));

    await world.db
      .update(tables.teamsPeople)
      .set({ userId: null })
      .where(eq(tables.teamsPeople.id, marcus.id));

    const send = async (
      now: Date,
      owed: { about: string; kind: "given" | "invite" | "nudge"; words?: string },
    ) => {
      await db.transaction((tx) =>
        oweMessage(tx, { ...owed, notBefore: now, personId: marcus.id }),
      );

      await world.db
        .update(tables.teamsMessages)
        .set({ createdAt: now })
        .where(matching.teamsMessages({ sentAt: { isNull: true } }));

      const due = await world.db.query.teamsMessages.findMany({
        orderBy: { id: "asc" },
        where: { notBefore: { lte: now }, sentAt: { isNull: true } },
      });

      const taken = await Promise.all(due.map(({ id }) => takeMessage({ id, now })));
      return taken.filter((message) => message !== null);
    };

    const given = { about: workId, kind: "given" } as const;
    await isNews();

    // Before the invitation, and in the same minute: it says what they were given.
    await expect(send(WORKING, given)).resolves.toStrictEqual([]);
    await expect(send(WORKING, { about: maya.id, kind: "invite" })).resolves.toHaveLength(1);

    // Another day, something new is news, and its button lets them in.
    await isNews();

    await expect(send(MORNING, given)).resolves.toMatchObject([
      { kind: "given", wayIn: expect.stringMatching(/^\/i\//u) },
    ]);
  });

  it("keeps somebody's own words until the invitation left, and never drops them", async () => {
    const world = await makeTeamsWorld();
    const { maya, noah } = world.people;

    await world.db
      .update(tables.teamsPeople)
      .set({ userId: null })
      .where(eq(tables.teamsPeople.id, noah.id));

    await db.transaction((tx) =>
      oweMessage(tx, {
        about: toNudgeAbout({ fromId: maya.id, words: "Call me" }),
        kind: "nudge",
        notBefore: WORKING,
        personId: noah.id,
        words: "Call me",
      }),
    );

    const [message] = await readMessages(world);
    const id = message?.id ?? "";

    await expect(takeMessage({ id, now: WORKING })).resolves.toBeNull();

    await db.transaction((tx) =>
      oweMessage(tx, { about: maya.id, kind: "invite", notBefore: WORKING, personId: noah.id }),
    );

    const invitation = foundRow(
      await world.db.query.teamsMessages.findFirst({ where: { kind: "invite" } }),
    );

    await expect(takeMessage({ id: invitation.id, now: WORKING })).resolves.not.toBeNull();

    await expect(takeMessage({ id, now: MORNING })).resolves.toMatchObject({
      wayIn: expect.stringMatching(/^\/i\//u),
      words: "Call me",
    });
  });

  it("sends no key to an email being put right while it leaves", async () => {
    const world = await makeTeamsWorld();
    const { marcus } = world.people;

    await world.db
      .update(tables.teamsPeople)
      .set({ userId: null })
      .where(eq(tables.teamsPeople.id, marcus.id));

    await db.transaction((tx) =>
      oweMessage(tx, { about: "x", kind: "invite", notBefore: WORKING, personId: marcus.id }),
    );

    const [message] = await readMessages(world);

    const taken = await actWhileDeciding({
      act: () => takeMessage({ id: message?.id ?? "", now: WORKING }),
      decide: ({ db: client }) =>
        client
          .update(tables.teamsPeople)
          .set({ email: "marcus.right@finch.example" })
          .where(eq(tables.teamsPeople.id, marcus.id)),
      organizationId: world.organizationId,
    });

    expect(taken).toBeNull();

    await expect(readMessages(world)).resolves.toStrictEqual([]);

    await expect(
      world.db.$count(
        tables.teamsPeople,
        matching.teamsPeople({ id: marcus.id, inviteDigest: { isNotNull: true } }),
      ),
    ).resolves.toBe(0);
  });

  it("names nobody who waits to somebody who stopped running it before the message left", async () => {
    const world = await makeTeamsWorld();
    const { maya } = world.people;

    await db.transaction((tx) =>
      oweMessage(tx, { about: "join", kind: "asked", notBefore: WORKING, personId: maya.id }),
    );

    await world.db
      .update(tables.teamsPeople)
      .set({ role: "learns" })
      .where(eq(tables.teamsPeople.id, maya.id));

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

        const { organizationId } = world;
        await failCard({ id, organizationId, pausedAt: new Date("2999-01-01") });

        await db
          .update(tables.brandPeriods)
          .set({ settledMicros: 500_000_000n })
          .where(eq(tables.brandPeriods.organizationId, organizationId));
      }

      await db.transaction((tx) =>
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

    const { id: assignmentId } = foundRow(
      await world.db
        .insert(tables.teamsAssignments)
        .values({ kind: "task", words: "Read the new price list" })
        .returning(),
    );

    await world.db
      .insert(tables.teamsWorks)
      .values({ assignmentId, dueOn: new Date("2026-06-05"), kind: "task", personId: nina.id });

    const takeWith = async (awayFrom: string) => {
      await world.db
        .update(tables.teamsPeople)
        .set({ awayFrom: new Date(awayFrom), buddyId: marcus.id })
        .where(eq(tables.teamsPeople.id, nina.id));

      await db.transaction(async (tx) => {
        const week = { notBefore: WORKING };
        await oweMessage(tx, { ...week, about: monday, kind: "leadWeek", personId: leo.id });
        await oweMessage(tx, { ...week, about: nina.id, kind: "buddy", personId: marcus.id });
      });

      const messages = await world.db.query.teamsMessages.findMany({
        orderBy: { kind: "asc" },
        where: { sentAt: { isNull: true } },
      });

      const taken = await Promise.all(messages.map(({ id }) => takeMessage({ id, now: WORKING })));
      await world.db.delete(tables.teamsMessages);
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

    await world.db
      .insert(tables.teamsGroupPeople)
      .values({ groupId, joinedOn: WORKING, personId: waiting.id });

    const owe = (about: string) =>
      db.transaction((tx) =>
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

    await world.db
      .update(tables.teamsGroupPeople)
      .set({ leads: false })
      .where(matching.teamsGroupPeople({ groupId, personId: leo.id }));

    await expect(take()).resolves.toStrictEqual([]);
  });
});
