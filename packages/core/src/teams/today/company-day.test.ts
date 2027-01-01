import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { oweMessage } from "../messages/owe-message";
import { takeMessage } from "../messages/send-messages";
import { finishWork } from "../work/finish-work";
import { giveMissing } from "../work/give-missing";
import {
  bringBackWhoIsDue,
  closeLastDays,
  findMonday,
  listCompaniesAtDawn,
  listRenewalLots,
  oweLeadNotes,
  oweReminders,
  renew,
} from "./company-day";
import { seeToday } from "./see-today";

const WEDNESDAY = new Date("2026-06-03T08:12:00Z");
const MONDAY = new Date("2026-06-08T08:12:00Z");
const MONDAY_AT_TEN = new Date("2026-06-08T14:00:00Z");
const NEXT_YEAR = new Date("2027-05-20T08:12:00Z");

/** Asked of Nina, and nothing has reached her yet. */
async function askByDay(world: TeamsWorld, attrs: { dueOn?: Date; everyMonths?: number }) {
  const training = foundRow(
    await world.db
      .insert(tables.teamsTrainings)
      .values({ state: "ready", title: "Harassment at work" })
      .returning(),
  );

  const assignment = foundRow(
    await world.db
      .insert(tables.teamsAssignments)
      .values({ kind: "training", trainingId: training.id, ...attrs })
      .returning(),
  );

  await world.db
    .insert(tables.teamsAssignmentTargets)
    .values({ assignmentId: assignment.id, personId: world.people.nina.id });

  return training.id;
}

async function giveByDay(world: TeamsWorld, attrs: Parameters<typeof askByDay>[1]) {
  const trainingId = await askByDay(world, attrs);

  await db.transaction((tx) =>
    giveMissing(tx, {
      now: new Date(),
      organizationId: world.organizationId,
      personIds: [world.people.nina.id],
    }),
  );

  return trainingId;
}

/** Something of it is theirs to do, on their own screen. */
async function askToSign(world: TeamsWorld, trainingId: string) {
  const policyHash = "how-we-talk";

  await world.db
    .insert(tables.teamsTexts)
    .values({ hash: policyHash, kind: "policy", language: "en", words: "Nobody is touched." });

  await world.db
    .update(tables.teamsTrainings)
    .set({ policyHash })
    .where(eq(tables.teamsTrainings.id, trainingId));
}

/** Given to Nina alone on June 1, with nothing else due. */
async function giveForTheTenth() {
  const world = await makeTeamsWorld();
  await world.db.update(tables.teamsWorks).set({ dueOn: null });
  vi.setSystemTime(new Date("2026-06-01T08:12:00Z"));
  return { trainingId: await giveByDay(world, { dueOn: new Date("2026-06-10") }), world };
}

const worksOfNina = (world: TeamsWorld, trainingId: string) =>
  world.db.query.teamsWorks.findMany({
    orderBy: { round: "asc" },
    where: { personId: world.people.nina.id, trainingId },
  });

describe("a company's morning", () => {
  beforeEach(() => vi.useFakeTimers({ now: WEDNESDAY, toFake: ["Date"] }));

  it("writes a week and two days before a day, once each, and never to somebody away", async () => {
    const { trainingId, world } = await giveForTheTenth();
    const { organizationId, people } = world;
    await askToSign(world, trainingId);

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

    const messages = await world.db.query.teamsMessages.findMany({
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

  it("reminds whoever teaches it of what only a person can teach, and never the one who'd be taught", async () => {
    const { trainingId, world } = await giveForTheTenth();
    const { organizationId, people } = world;
    vi.setSystemTime(WEDNESDAY);
    await oweReminders({ now: WEDNESDAY, organizationId });

    const messages = await world.db.query.teamsMessages.findMany();

    // Leo leads Nina.
    expect(messages).toMatchObject([
      { about: `${trainingId}/2026-06-10`, kind: "toTeach", personId: people.leo.id },
    ]);

    const now = new Date("2026-06-03T14:00:00Z");

    await expect(takeMessage({ id: messages[0]?.id ?? "", now })).resolves.toMatchObject({
      facts: {
        names: ["Nina Park"],
        path: `/required/${trainingId}/taught?by=2026-06-10`,
        title: "Harassment at work",
      },
    });

    const { assignmentId } = foundRow(
      await world.db.query.teamsWorks.findFirst({ where: { trainingId } }),
    );

    // Whatever was owed to Nina goes, as nothing of it is theirs to start.
    await db.transaction(async (tx) => {
      const owed = { notBefore: now, personId: people.nina.id };
      await oweMessage(tx, { ...owed, about: "2026-06-10", kind: "dueSoon" });
      await oweMessage(tx, { ...owed, about: assignmentId, kind: "given" });
    });

    const toNina = await world.db.query.teamsMessages.findMany({
      where: { personId: people.nina.id },
    });

    await expect(
      Promise.all(toNina.map(({ id }) => takeMessage({ id, now }))),
    ).resolves.toStrictEqual([null, null]);

    const { open } = await get(world, { as: "nina", capability: seeToday });

    expect(open.filter((item) => item.trainingId === trainingId)).toStrictEqual([]);
  });

  it("gives somebody what stopped halfway before it reached them", async () => {
    const world = await makeTeamsWorld();
    const { organizationId } = world;
    const trainingId = await askByDay(world, { dueOn: new Date("2026-06-10") });
    const now = new Date("2026-06-04T08:12:00Z");

    const lots = await listRenewalLots({ now, organizationId });
    await Promise.all(lots.map((personIds) => renew({ now, organizationId, personIds })));

    await expect(worksOfNina(world, trainingId)).resolves.toMatchObject([
      { dueOn: new Date("2026-06-10") },
    ]);
  });

  it("brings back who was away, with their days added, and starts next year's round clean", async () => {
    const world = await makeTeamsWorld();
    const { db: client, organizationId, people } = world;
    const trainingId = await giveByDay(world, { dueOn: new Date("2026-06-20"), everyMonths: 12 });

    await client
      .update(tables.teamsPeople)
      .set({ awayFrom: new Date("2026-06-03"), awayUntil: new Date("2026-06-17") })
      .where(eq(tables.teamsPeople.id, people.nina.id));

    const back = new Date("2026-06-17T08:12:00Z");
    await bringBackWhoIsDue({ now: back, organizationId });
    const [first] = await worksOfNina(world, trainingId);

    expect(first?.dueOn).toStrictEqual(new Date("2026-07-04"));

    await db.transaction((tx) =>
      finishWork(tx, {
        facts: { taught: { at: "The shop", by: "Ruth Adler", on: new Date("2026-06-17") } },
        now: back,
        organizationId,
        workId: first?.id ?? "",
      }),
    );

    vi.setSystemTime(NEXT_YEAR);
    const lots = await listRenewalLots({ now: NEXT_YEAR, organizationId });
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

  it("ends last days and forgets who left a month ago, in a closed company too, and nothing they did elsewhere", async () => {
    const [world, elsewhere] = await Promise.all([makeTeamsWorld(), makeTeamsWorld()]);
    const { db: client, organizationId, people } = world;
    const longAfter = new Date("2027-04-10T08:12:00Z");
    const yesterday = new Date("2027-04-09");

    const herRuns = await client.$count(
      tables.practiceRuns,
      eq(tables.practiceRuns.userId, people.nina.userId),
    );

    await Promise.all([
      client.update(tables.teamsCompanies).set({ closedAt: WEDNESDAY }),
      client
        .update(tables.teamsPeople)
        .set({ leavesOn: yesterday })
        .where(matching.teamsPeople({ id: { in: [people.noah.id, people.victor.id] } })),
      db.insert(tables.practiceRuns).values(
        [
          { organizationId, userId: people.former.userId },
          { organizationId: elsewhere.organizationId, userId: people.former.userId },
        ].map((run) => ({ ...run, channel: "chat" as const, page: {} })),
      ),
    ]);

    vi.setSystemTime(longAfter);

    await expect(listCompaniesAtDawn(longAfter)).resolves.toContainEqual({
      isClosed: true,
      organizationId,
    });

    await closeLastDays({ now: longAfter, organizationId });

    // Its only owner too, at once, and whoever ran it owns it from then.
    await expect(
      client.query.teamsPeople.findFirst({ where: { id: people.victor.id } }),
    ).resolves.toMatchObject({ leavesOn: null, leftOn: yesterday, role: "learns" });

    await closeLastDays({ now: longAfter, organizationId });

    const [noah, maya, runs] = await Promise.all([
      client.query.teamsPeople.findFirst({ where: { id: people.noah.id } }),
      client.query.teamsPeople.findFirst({ where: { id: people.maya.id } }),
      db.query.practiceRuns.findMany({
        columns: { organizationId: true },
        where: { userId: people.former.userId },
      }),
    ]);

    expect(noah).toMatchObject({ leavesOn: null, leftOn: yesterday });
    expect(maya).toMatchObject({ leftOn: null, role: "owns" });
    expect(runs).toStrictEqual([{ organizationId: elsewhere.organizationId }]);

    await expect(
      client.$count(tables.practiceRuns, eq(tables.practiceRuns.userId, people.nina.userId)),
    ).resolves.toBe(herRuns);
  });

  it("writes to a lead on a Monday about whoever is in their team as it leaves", async () => {
    const world = await makeTeamsWorld();
    const { db: client, organizationId, people, refunds } = world;

    await expect(findMonday({ now: WEDNESDAY, organizationId })).resolves.toBeNull();

    const monday = await findMonday({ now: MONDAY, organizationId });
    await client.update(tables.teamsWorks).set({ dueOn: null });

    await client
      .update(tables.teamsWorks)
      .set({ dueOn: new Date("2026-06-12") })
      .where(
        matching.teamsWorks({
          id: {
            in: [refunds.workOf("nina"), refunds.workOf("noah"), world.lifting.workOf("carla")],
          },
        }),
      );

    await oweLeadNotes({ monday: monday ?? MONDAY, now: MONDAY, organizationId });
    const messages = await client.query.teamsMessages.findMany({ where: { kind: "leadWeek" } });

    await client
      .delete(tables.teamsGroupPeople)
      .where(eq(tables.teamsGroupPeople.personId, people.nina.id));

    await client
      .update(tables.teamsGroupPeople)
      .set({ leads: false })
      .where(eq(tables.teamsGroupPeople.personId, people.elena.id));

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
