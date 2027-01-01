import { foundRow } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { give } from "../giving/give";
import { stopGiving } from "../giving/stop-giving";
import { sayAway } from "../people/say-away";
import { returnMessage, takeMessage } from "./send-messages";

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

/** What reaches her at this hour. */
async function hear(world: TeamsWorld, now: Date) {
  const waiting = await listWaiting(world);
  const taken = await Promise.all(waiting.map(({ id }) => takeMessage({ id, now })));

  return taken.flatMap((message) =>
    message?.kind === "given" && message.facts.kind === "things"
      ? [message.facts.things.map(({ title }) => title)]
      : [],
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

  it("is told again when its message came back, and what comes after one left has its own", async () => {
    const world = await makeTeamsWorld();
    vi.setSystemTime(OPEN);
    await giveCarla(world, { what: task("Read the handbook") });
    const { id } = foundRow((await listWaiting(world))[0]);

    await expect(hear(world, OPEN)).resolves.toStrictEqual([["Read the handbook"]]);

    await giveCarla(world, { what: task("Find the folders") });

    await expect(hear(world, LATER)).resolves.toStrictEqual([["Find the folders"]]);

    await returnMessage({ id, now: OPEN });

    await expect(hear(world, LATER)).resolves.toStrictEqual([["Read the handbook"]]);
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
