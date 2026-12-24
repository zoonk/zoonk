import { prisma } from "@zoonk/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { takeMessage } from "../messages/send-messages";
import { finishWork } from "../work/finish-work";
import { giveMissing } from "../work/give-missing";
import {
  bringBackWhoIsDue,
  findMonday,
  listRenewalLots,
  oweLeadNotes,
  oweReminders,
  renew,
} from "./company-day";

/** A Wednesday, before work in New York. */
const WEDNESDAY = new Date("2026-06-03T08:12:00Z");
const MONDAY = new Date("2026-06-08T08:12:00Z");
const MONDAY_AT_TEN = new Date("2026-06-08T14:00:00Z");
const NEXT_YEAR = new Date("2027-05-20T08:12:00Z");

async function giveByDay(world: TeamsWorld, attrs: { dueOn?: Date; everyMonths?: number }) {
  const training = await world.db.teamsTraining.create({
    data: { state: "ready", title: "Harassment at work" },
  });

  const assignment = await world.db.teamsAssignment.create({
    data: { kind: "training", trainingId: training.id, ...attrs },
  });

  await world.db.teamsAssignmentTarget.create({
    data: { assignmentId: assignment.id, personId: world.people.nina.id },
  });

  await prisma.$transaction((tx) =>
    giveMissing(tx, {
      now: new Date(),
      organizationId: world.organizationId,
      personIds: [world.people.nina.id],
    }),
  );

  return training.id;
}

const worksOfNina = (world: TeamsWorld, trainingId: string) =>
  world.db.teamsWork.findMany({
    orderBy: { round: "asc" },
    where: { personId: world.people.nina.id, trainingId },
  });

describe("a company's morning", () => {
  beforeEach(() => vi.useFakeTimers({ now: WEDNESDAY, toFake: ["Date"] }));

  afterEach(() => vi.useRealTimers());

  it("writes a week and two days before a day, once each, and never to somebody away", async () => {
    const world = await makeTeamsWorld();
    const { organizationId, people } = world;
    await world.db.teamsWork.updateMany({ data: { dueOn: null }, where: {} });
    vi.setSystemTime(new Date("2026-06-01T08:12:00Z"));
    await giveByDay(world, { dueOn: new Date("2026-06-10") });

    const morning = async (day: string) => {
      const now = new Date(`${day}T08:12:00Z`);
      vi.setSystemTime(now);
      await oweReminders({ now, organizationId });
      await oweReminders({ now, organizationId });
    };

    await morning("2026-06-03");
    await morning("2026-06-05");
    await morning("2026-06-08");
    await morning("2026-06-09");

    const messages = await world.db.teamsMessage.findMany({
      orderBy: { notBefore: "asc" },
      where: { kind: "dueSoon" },
    });

    expect(messages.map(({ about, day, personId }) => ({ about, day, personId }))).toStrictEqual(
      ["2026-06-03", "2026-06-08"].map((day) => ({
        about: "2026-06-10",
        day: new Date(day),
        personId: people.nina.id,
      })),
    );
  });

  it("brings back who was away, with their days added, and starts next year's round clean", async () => {
    const world = await makeTeamsWorld();
    const { db, organizationId, people } = world;
    const trainingId = await giveByDay(world, { dueOn: new Date("2026-06-20"), everyMonths: 12 });

    await db.teamsPerson.updateMany({
      data: { awayFrom: new Date("2026-06-03"), awayUntil: new Date("2026-06-17") },
      where: { id: people.nina.id },
    });

    const back = new Date("2026-06-17T08:12:00Z");
    await bringBackWhoIsDue({ now: back, organizationId });
    const [first] = await worksOfNina(world, trainingId);

    expect(first?.dueOn).toStrictEqual(new Date("2026-07-04"));

    await prisma.$transaction((tx) =>
      finishWork(tx, {
        facts: { taught: { at: "The shop", by: "Ruth Adler", on: new Date("2026-06-18") } },
        now: back,
        organizationId,
        workId: first?.id ?? "",
      }),
    );

    vi.setSystemTime(NEXT_YEAR);
    const lots = await listRenewalLots(organizationId);
    const [personIds = []] = lots;

    await Promise.all([
      renew({ now: NEXT_YEAR, organizationId, personIds }),
      renew({ now: NEXT_YEAR, organizationId, personIds }),
    ]);

    const rounds = await worksOfNina(world, trainingId);

    expect(
      rounds.map(({ doneOn, dueOn, result, round, startedOn }) => ({
        doneOn,
        dueOn,
        result,
        round,
        startedOn,
      })),
    ).toStrictEqual([
      {
        doneOn: new Date("2026-06-17"),
        dueOn: new Date("2026-07-04"),
        result: null,
        round: 1,
        startedOn: new Date("2026-06-17"),
      },
      { doneOn: null, dueOn: new Date("2027-06-17"), result: null, round: 2, startedOn: null },
    ]);
  });

  it("writes to a lead on a Monday about whoever is in their team as it leaves", async () => {
    const world = await makeTeamsWorld();
    const { db, organizationId, people, refunds } = world;

    await expect(findMonday({ now: WEDNESDAY, organizationId })).resolves.toBeNull();

    const monday = await findMonday({ now: MONDAY, organizationId });
    await db.teamsWork.updateMany({ data: { dueOn: null }, where: {} });

    await db.teamsWork.updateMany({
      data: { dueOn: new Date("2026-06-12") },
      where: {
        id: { in: [refunds.workOf("nina"), refunds.workOf("noah"), world.lifting.workOf("carla")] },
      },
    });

    await oweLeadNotes({ monday: monday ?? MONDAY, now: MONDAY, organizationId });
    const messages = await db.teamsMessage.findMany({ where: { kind: "leadWeek" } });

    // Before it leaves, Nina goes to another team and Elena stops leading hers.
    await db.teamsGroupPerson.deleteMany({ where: { personId: people.nina.id } });

    await db.teamsGroupPerson.updateMany({
      data: { leads: false },
      where: { personId: people.elena.id },
    });

    vi.setSystemTime(MONDAY_AT_TEN);

    const take = (persona: "elena" | "leo") =>
      takeMessage({
        id: messages.find(({ personId }) => personId === people[persona].id)?.id ?? "",
        now: MONDAY_AT_TEN,
      });

    expect(messages.map(({ about }) => about)).toStrictEqual(["2026-06-08", "2026-06-08"]);

    await expect(take("leo")).resolves.toMatchObject({
      facts: {
        waiting: [{ dueOn: new Date("2026-06-12"), people: 1, title: "Refunds after 30 days" }],
      },
    });

    await expect(take("elena")).resolves.toBeNull();
  });
});
