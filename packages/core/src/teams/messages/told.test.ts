import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_HOUR, MS_PER_MINUTE } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { actWhileDeciding } from "../_test-utils/act-while";
import { get } from "../_test-utils/ask-teams";
import { sendMessage } from "../_test-utils/send-message";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { give } from "../giving/give";
import { stopGiving } from "../giving/stop-giving";
import { givePath } from "../path/give-path";
import { makePath } from "../path/make-path";
import { sayAway } from "../people/say-away";
import { excusePerson } from "../required/excuse";
import { oweReminders } from "../today/company-day";
import { returnMessage } from "./end-message";
import { oweMessage } from "./owe-message";
import { listDueMessages, takeMessage } from "./send-messages";

const AFTER_HOURS = new Date("2027-01-05T00:10:00Z");
const A_MINUTE_LATER = new Date(AFTER_HOURS.getTime() + MS_PER_MINUTE);
const OPEN = new Date("2027-01-05T15:00:00Z");
const LATER = new Date("2027-01-05T16:00:00Z");

function giveCarla(world: TeamsWorld, sent: { by?: object; what: object }) {
  return get(world, {
    capability: give,
    sent: {
      by: null,
      to: { groupIds: [], kind: "some", personIds: [world.people.carla.id] },
      whoeverJoins: false,
      ...sent,
    },
  });
}

const task = (words: string) => ({ kind: "task", words });

function listWaiting(world: TeamsWorld) {
  return world.db.query.teamsMessages.findMany({
    where: { kind: "given", personId: world.people.carla.id, sentAt: { isNull: true } },
  });
}

async function listUntold(world: TeamsWorld) {
  const works = await world.db.query.teamsWorks.findMany({
    where: { personId: world.people.carla.id, toldAt: { isNull: true } },
    with: { assignment: true },
  });

  return works.map(({ assignment }) => assignment.words);
}

/** On the list, and nobody has logged in as her. */
async function logOutForGood(world: TeamsWorld) {
  await world.db
    .update(tables.teamsPeople)
    .set({ userId: null })
    .where(eq(tables.teamsPeople.id, world.people.carla.id));
}

/** What reaches her at this hour. */
async function hear(world: TeamsWorld, now: Date) {
  const waiting = await listWaiting(world);
  const taken = await Promise.all(waiting.map(({ id }) => sendMessage({ id, now })));

  return taken.flatMap((message) =>
    message?.kind === "given" ? [message.facts.things.map(({ title }) => title)] : [],
  );
}

describe("what somebody was given", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2027-01-04T15:00:00Z"), toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is told once, in one message that says all of it as it is when it leaves", async () => {
    const world = await makeTeamsWorld();
    const personId = world.people.carla.id;
    vi.setSystemTime(AFTER_HOURS);

    await get(world, {
      capability: sayAway,
      sent: { away: { from: "2027-01-04", until: null }, personId },
    });

    const by = { days: 10, kind: "daysIn" };
    const first = await giveCarla(world, { by, what: task("Read the handbook") });
    await giveCarla(world, { what: task("Find the folders") });
    await giveCarla(world, { what: task("Meet the night shift") });

    await expect(listWaiting(world)).resolves.toStrictEqual([]);

    await get(world, { capability: sayAway, sent: { away: null, personId } });
    await get(world, { capability: stopGiving, sent: { assignmentId: first.assignmentId } });

    await expect(hear(world, AFTER_HOURS)).resolves.toStrictEqual([]);

    await expect(hear(world, OPEN)).resolves.toStrictEqual([
      ["Find the folders", "Meet the night shift"],
    ]);

    await expect(hear(world, LATER)).resolves.toStrictEqual([]);
  });

  it("is told whichever giving of it they have by then, and is never due before that", async () => {
    const world = await makeTeamsWorld();
    const { trainingId } = world.refunds;
    const what = { kind: "training", trainingId };
    vi.setSystemTime(AFTER_HOURS);
    await giveCarla(world, { what });
    vi.setSystemTime(A_MINUTE_LATER);

    const second = await giveCarla(world, { by: { day: "2027-01-04", kind: "day" }, what });

    await expect(
      world.db.query.teamsWorks.findMany({
        where: { personId: world.people.carla.id, trainingId },
      }),
    ).resolves.toMatchObject([
      { assignmentId: second.assignmentId, dueOn: new Date("2027-01-05") },
    ]);

    await expect(hear(world, OPEN)).resolves.toHaveLength(1);
  });

  it("is told once the mail service took it, however many tries that takes, counted from the first refusal", async () => {
    const world = await makeTeamsWorld();
    const personId = world.people.carla.id;
    await giveCarla(world, { what: task("Read the handbook") });
    const { id } = foundRow((await listWaiting(world))[0]);

    await get(world, {
      capability: sayAway,
      sent: { away: { from: "2027-01-04", until: "2027-01-11" }, personId },
    });

    const back = new Date("2027-01-11T15:05:00Z");
    vi.setSystemTime(back);
    await get(world, { capability: sayAway, sent: { away: null, personId } });

    await expect(takeMessage({ id, now: back })).resolves.toMatchObject({ id });

    await returnMessage({ id, now: back });

    await expect(listUntold(world)).resolves.toStrictEqual(["Read the handbook"]);

    await expect(hear(world, new Date("2027-01-11T15:20:00Z"))).resolves.toStrictEqual([
      ["Read the handbook"],
    ]);

    await expect(listUntold(world)).resolves.toStrictEqual([]);
  });

  it("is told by a later run when the one that had it stopped, and not without end", async () => {
    const world = await makeTeamsWorld();
    vi.setSystemTime(OPEN);
    await giveCarla(world, { what: task("Read the handbook") });
    const { id } = foundRow((await listWaiting(world))[0]);
    const { organizationId } = world;

    await expect(takeMessage({ id, now: OPEN })).resolves.toMatchObject({ id });

    // While it's being sent nobody else has it, and nothing more is said of it.
    const soon = new Date(OPEN.getTime() + MS_PER_MINUTE);
    await giveCarla(world, { what: task("Find the folders") });

    await expect(listWaiting(world)).resolves.toHaveLength(2);
    await expect(listDueMessages(soon, organizationId)).resolves.not.toContain(id);
    await expect(hear(world, soon)).resolves.toStrictEqual([]);

    await expect(listDueMessages(LATER, organizationId)).resolves.toContain(id);
    await expect(takeMessage({ id, now: LATER })).resolves.toMatchObject({ id });

    const third = new Date(LATER.getTime() + MS_PER_HOUR);
    const fourth = new Date(third.getTime() + MS_PER_HOUR);

    await expect(takeMessage({ id, now: third })).resolves.toMatchObject({ id });
    await expect(takeMessage({ id, now: fourth })).resolves.toBeNull();
    await expect(listUntold(world)).resolves.toStrictEqual([]);
  });

  it("is told beside a month that begins, in the same message", async () => {
    const world = await makeTeamsWorld();
    vi.setSystemTime(OPEN);
    await giveCarla(world, { what: task("File the report") });
    const things = [{ at: null, day: 1, kind: "do", who: null, words: "Meet your lead" }];

    const { pathId } = await get(world, {
      capability: makePath,
      sent: { from: { kind: "rows", things, title: "Our team" } },
    });

    const to = { day: "2027-01-05", kind: "person", personId: world.people.carla.id };
    await get(world, { capability: givePath, sent: { pathId, to } });
    const { id } = foundRow((await listWaiting(world))[0]);

    await expect(sendMessage({ id, now: OPEN })).resolves.toMatchObject({
      facts: {
        month: { startsOn: new Date("2027-01-05") },
        things: [{ title: "File the report" }],
      },
    });

    await expect(listUntold(world)).resolves.toStrictEqual([]);
  });

  it("is told after an invitation when that one didn't say it, whenever its message was owed", async () => {
    const world = await makeTeamsWorld();
    const personId = world.people.carla.id;
    await logOutForGood(world);
    await giveCarla(world, { what: task("Read the handbook") });

    await db.transaction((tx) => oweMessage(tx, { about: "start", kind: "invite", personId }));

    const invitation = foundRow(
      await world.db.query.teamsMessages.findFirst({ where: { kind: "invite", personId } }),
    );

    const invitedAt = new Date("2027-01-04T15:20:00Z");
    vi.setSystemTime(invitedAt);

    await expect(hear(world, invitedAt)).resolves.toStrictEqual([]);
    await expect(sendMessage({ id: invitation.id, now: invitedAt })).resolves.not.toBeNull();

    vi.setSystemTime(new Date("2027-01-04T15:21:00Z"));
    await giveCarla(world, { what: { kind: "training", trainingId: world.refunds.trainingId } });

    await expect(hear(world, OPEN)).resolves.toStrictEqual([["Refunds after 30 days"]]);
  });

  it("is told to them as they are once they're held: in since, or away", async () => {
    const world = await makeTeamsWorld();
    const { carla } = world.people;
    await logOutForGood(world);
    vi.setSystemTime(OPEN);
    await giveCarla(world, { what: task("Read the handbook") });
    const { id } = foundRow((await listWaiting(world))[0]);

    const cameIn = await actWhileDeciding({
      act: () => takeMessage({ id, now: OPEN }),
      decide: ({ db: client }) =>
        client
          .update(tables.teamsPeople)
          .set({ userId: carla.userId })
          .where(eq(tables.teamsPeople.id, carla.id)),
      organizationId: world.organizationId,
    });

    expect(cameIn).toMatchObject({ kind: "given", wayIn: null });

    await returnMessage({ id, now: OPEN });

    const wentAway = await actWhileDeciding({
      act: () => takeMessage({ id, now: LATER }),
      decide: ({ db: client }) =>
        client
          .update(tables.teamsPeople)
          .set({ awayFrom: new Date("2027-01-05") })
          .where(eq(tables.teamsPeople.id, carla.id)),
      organizationId: world.organizationId,
    });

    expect(wentAway).toBeNull();

    await expect(listUntold(world)).resolves.toStrictEqual(["Read the handbook"]);
  });

  it("has the day Today shows, and is in no reminder before they heard of it", async () => {
    const world = await makeTeamsWorld();
    const { organizationId, refunds } = world;
    vi.setSystemTime(new Date("2027-01-09T00:05:00Z"));

    await giveCarla(world, {
      by: { days: 7, kind: "daysIn" },
      what: { kind: "training", trainingId: refunds.trainingId },
    });

    const monday = new Date("2027-01-11T14:05:00Z");
    vi.setSystemTime(new Date("2027-01-11T09:05:00Z"));
    await oweReminders({ now: new Date(), organizationId });

    await expect(
      world.db.$count(tables.teamsMessages, matching.teamsMessages({ kind: "dueSoon" })),
    ).resolves.toBe(0);

    const work = await world.db.query.teamsWorks.findFirst({
      where: { personId: world.people.carla.id, trainingId: refunds.trainingId },
    });

    await get(world, {
      capability: excusePerson,
      sent: { until: "2027-02-01", why: "Handled elsewhere", workId: work?.id },
    });

    const { id } = foundRow((await listWaiting(world))[0]);

    await expect(sendMessage({ id, now: monday })).resolves.toMatchObject({
      facts: { things: [{ dueOn: null, title: "Refunds after 30 days" }] },
    });
  });

  it("is never lost when it's given in the instant a message leaves", async () => {
    const world = await makeTeamsWorld();
    vi.setSystemTime(OPEN);
    await giveCarla(world, { what: task("The first") });

    const heard = await Promise.all(
      ["The second", "The third", "The fourth"].map(async (words) => {
        const [now] = await Promise.all([
          hear(world, OPEN),
          giveCarla(world, { what: task(words) }),
        ]);

        return now.flat();
      }),
    );

    const left = (await hear(world, LATER)).flat();

    const all = [...heard.flat(), ...left];

    expect(all).toHaveLength(4);

    expect(new Set(all)).toStrictEqual(
      new Set(["The first", "The fourth", "The second", "The third"]),
    );
  });
});
