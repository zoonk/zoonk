import { db as database, eq, foundRow, matching, tables } from "@zoonk/db";
import { addDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sofaArrivedTorn } from "../../practice/ready/sofa-arrived-torn";
import { anEmail } from "../_test-utils/an-email";
import { get } from "../_test-utils/ask-teams";
import { invitePerson } from "../_test-utils/invite-person";
import { startPaying } from "../_test-utils/paying-team";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { type TeamsCapability } from "../access/define-teams-capability";
import { runTeamsCapability } from "../access/run-teams-capability";
import { openWaitingStays } from "../people/stays";
import { readRequired } from "../required/read-required";
import { seePerson } from "../results/see-person";
import { retireTraining } from "../trainings/change-training";
import { changeDay, changeTheirDay } from "./change-day";
import { give } from "./give";
import { listTargets, previewGiving } from "./preview-giving";
import { seeGiving } from "./see-giving";
import { stopGiving, takeBack } from "./stop-giving";

const FAR = "2099-01-08";

const some = (attrs: object) => ({ groupIds: [], kind: "some", personIds: [], ...attrs });

describe("giving", () => {
  let world: TeamsWorld;

  const run = (persona: Persona, capability: TeamsCapability, sent: object) =>
    world.as(persona, () =>
      runTeamsCapability({ capability, company: world.organizationId, sent }),
    );

  const giveTo = (persona: Persona, to: object, more: object = {}) =>
    run(persona, give, {
      by: { day: FAR, kind: "day" },
      everyMonths: null,
      to,
      what: { kind: "training", trainingId: world.refunds.trainingId },
      whoeverJoins: true,
      ...more,
    });

  const setAway = ({ id }: { id: string }, awayFrom: Date | null) =>
    world.db.update(tables.teamsPeople).set({ awayFrom }).where(eq(tables.teamsPeople.id, id));

  beforeAll(async () => {
    world = await makeTeamsWorld({ isPaid: false });
  });

  it("needs a plan from the second person on, even for a lead whose team is one person", async () => {
    const to = { groupIds: [], kind: "some", personIds: [world.people.elena.id] };

    await expect(giveTo("elena", to)).resolves.toStrictEqual({
      reason: "noPlan",
      status: "refused",
    });

    await startPaying(world);

    await expect(giveTo("elena", to)).resolves.toMatchObject({ status: "ready" });
  });

  it("reaches only whom a lead leads, and never everybody", async () => {
    const answers = await Promise.all([
      giveTo("leo", { kind: "everyone" }),
      giveTo("leo", some({ groupIds: [world.groupId("Warehouse")] })),
      giveTo("leo", some({ personIds: [world.people.carla.id] })),
      giveTo("leo", some({ groupIds: [world.groupId("Support")] })),
    ]);

    expect(answers.map((answer) => answer.status)).toStrictEqual([
      "refused",
      "notFound",
      "notFound",
      "ready",
    ]);
  });

  it("can't be stopped by somebody who leads only some of whom it's for", async () => {
    const assignment = foundRow(
      await world.db
        .insert(tables.teamsAssignments)
        .values({ kind: "task", words: "Read the new price list" })
        .returning(),
    );

    await world.db
      .insert(tables.teamsAssignmentTargets)
      .values(
        [world.people.nina.id, world.people.carla.id].map((personId) => ({
          assignmentId: assignment.id,
          personId,
        })),
      );

    const sent = { assignmentId: assignment.id };

    await expect(run("leo", stopGiving, sent)).resolves.toStrictEqual({
      reason: "alsoSomebodyElses",
      status: "refused",
    });

    await expect(run("maya", stopGiving, sent)).resolves.toMatchObject({ status: "ready" });
  });

  it("says who has it and gives them its new day, but for whoever got a day of their own later", async () => {
    const { db, people } = world;

    const assignment = foundRow(
      await db
        .insert(tables.teamsAssignments)
        .values({
          createdAt: new Date("2026-04-01T12:00:00.000Z"),
          dueOn: new Date(FAR),
          kind: "task",
          words: "Learn the new till",
        })
        .returning(),
    );

    const { id: assignmentId } = assignment;

    await db
      .insert(tables.teamsAssignmentTargets)
      .values([people.nina.id, people.noah.id].map((personId) => ({ assignmentId, personId })));

    const daysOf = async () => {
      const works = await db.query.teamsWorks.findMany({ where: { assignmentId } });

      return Object.fromEntries(
        works.map(({ dueOn, personId }) => [
          personId === people.nina.id ? "nina" : "noah",
          dueOn?.toISOString().slice(0, FAR.length),
        ]),
      );
    };

    const redate = (day: string) =>
      run("leo", changeDay, { assignmentId, by: { day, kind: "day" } });

    // Two weeks from when they hear of it, however long ago they got it.
    await run("leo", changeDay, { assignmentId, by: { days: 14, kind: "daysIn" } });
    const { toldOn } = await get(world, { capability: listTargets });
    const inTwoWeeks = toIsoDay(addDays(toldOn, 14));

    await expect(daysOf()).resolves.toStrictEqual({ nina: inTwoWeeks, noah: inTwoWeeks });

    await expect(redate("2099-01-20")).resolves.toMatchObject({ status: "ready" });
    await expect(daysOf()).resolves.toStrictEqual({ nina: "2099-01-20", noah: "2099-01-20" });

    // Somebody on leave still has it.
    await setAway(people.noah, new Date("2026-03-09"));
    await redate("2099-02-01");
    await setAway(people.noah, null);

    await expect(daysOf()).resolves.toStrictEqual({ nina: "2099-02-01", noah: "2099-02-01" });

    const ninas = foundRow(
      await db.query.teamsWorks.findFirst({ where: { assignmentId, personId: people.nina.id } }),
    );

    await run("leo", changeTheirDay, { day: "2099-03-01", workId: ninas.id });

    await expect(daysOf()).resolves.toStrictEqual({ nina: "2099-03-01", noah: "2099-02-01" });

    await expect(redate("2020-01-01")).resolves.toStrictEqual({
      reason: "dayPassed",
      status: "refused",
    });

    await db
      .update(tables.teamsWorks)
      .set({ startedOn: new Date() })
      .where(eq(tables.teamsWorks.id, ninas.id));

    await expect(run("leo", seeGiving, { assignmentId })).resolves.toStrictEqual({
      data: { forEveryone: false, notYet: 1, started: 1, to: ["Nina Park", "Noah Fischer"] },
      status: "ready",
    });
  });

  it("lets nobody but whoever runs the company change one person's day for what everybody has", async () => {
    const { db, people } = world;

    const assignment = foundRow(
      await db
        .insert(tables.teamsAssignments)
        .values({ forEveryone: true, kind: "task", words: "Read the fire plan" })
        .returning(),
    );

    const work = foundRow(
      await db
        .insert(tables.teamsWorks)
        .values({ assignmentId: assignment.id, kind: "task", personId: people.nina.id })
        .returning(),
    );

    const sent = { day: FAR, workId: work.id };

    await expect(run("leo", changeTheirDay, sent)).resolves.toStrictEqual({
      reason: "everyoneIsTheirs",
      status: "refused",
    });

    await expect(run("maya", changeTheirDay, sent)).resolves.toMatchObject({ status: "ready" });
  });

  it("is taken back from one person alone, and whoever started keeps it", async () => {
    const { db, people } = world;

    const assignment = foundRow(
      await db
        .insert(tables.teamsAssignments)
        .values({ kind: "task", words: "Tidy the back room" })
        .returning(),
    );

    const { id: assignmentId } = assignment;
    const both = [people.nina.id, people.noah.id];

    if (both.length > 0) {
      await db
        .insert(tables.teamsAssignmentTargets)
        .values(both.map((personId) => ({ assignmentId, personId })));
    }

    const [ninas, noahs] = await db
      .insert(tables.teamsWorks)
      .values(
        both.map((personId, index) => ({
          assignmentId,
          kind: "task",
          personId,
          startedOn: index === 0 ? new Date() : null,
        })),
      )
      .returning();

    await setAway(people.noah, new Date("2026-03-09"));

    await expect(run("leo", takeBack, { workId: noahs?.id })).resolves.toStrictEqual({
      data: { stillHasIt: false },
      status: "ready",
    });

    await setAway(people.noah, null);

    const readStopped = async () => {
      const { stoppedAt } = foundRow(
        await db.query.teamsAssignments.findFirst({ where: { id: assignmentId } }),
      );

      return stoppedAt !== null;
    };

    await expect(readStopped()).resolves.toBe(false);

    await expect(run("leo", takeBack, { workId: ninas?.id })).resolves.toStrictEqual({
      data: { stillHasIt: true },
      status: "ready",
    });

    await expect(readStopped()).resolves.toBe(true);
  });

  it("leaves whoever hasn't started once a course is off the list, and whoever has can finish", async () => {
    const own = await makeTeamsWorld();
    const { db, organizationId, refunds } = own;
    const { trainingId } = refunds;
    const ninas = refunds.workOf("nina");

    await db
      .insert(tables.teamsAssignments)
      .values({ forEveryone: true, kind: "training", trainingId });

    await db
      .update(tables.teamsWorks)
      .set({ startedOn: new Date() })
      .where(eq(tables.teamsWorks.id, ninas));

    await expect(
      own.as("maya", () =>
        runTeamsCapability({
          capability: retireTraining,
          company: organizationId,
          sent: { trainingId },
        }),
      ),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(
      db.query.teamsWorks.findMany({
        columns: { id: true },
        where: { doneOn: { isNull: true }, trainingId },
      }),
    ).resolves.toStrictEqual([{ id: ninas }]);
  });

  it("writes to each person it reaches once, and gives nothing twice", async () => {
    const training = foundRow(
      await world.db
        .insert(tables.teamsTrainings)
        .values({ state: "ready", title: "Our woods and fabrics" })
        .returning(),
    );

    await world.db
      .insert(tables.teamsEditions)
      .values({
        courseId: world.refunds.courseId,
        language: "en",
        readyAt: new Date(),
        trainingId: training.id,
      });

    const what = { kind: "training", trainingId: training.id };

    const answers = await Promise.all([
      giveTo("maya", { kind: "everyone" }, { what }),
      giveTo("maya", { kind: "everyone" }, { what }),
    ]);

    const [works, people] = await Promise.all([
      world.db.query.teamsWorks.findMany({ where: { trainingId: training.id } }),
      world.db.$count(tables.teamsStays, matching.teamsStays({ toDay: { isNull: true } })),
    ]);

    const messages = await world.db.query.teamsMessages.findMany({
      where: {
        kind: "given",
        personId: { in: works.map(({ personId }) => personId) },
        sentAt: { isNull: true },
      },
    });

    expect(answers).toMatchObject([
      { data: { isGoing: false, people }, status: "ready" },
      { status: "ready" },
    ]);

    expect(new Set(works.map(({ personId }) => personId)).size).toBe(people);
    expect(works).toHaveLength(people);
    expect(messages).toHaveLength(people);
  });

  it("never gives a conversation with no page that passed its test, alone or in a course", async () => {
    const situation = foundRow(
      await world.db
        .insert(tables.teamsSituations)
        .values({
          channels: ["chat"],
          language: "en",
          page: { ...sofaArrivedTorn.page, offer: "Changed since it was tested." },
          readyId: sofaArrivedTorn.id,
          state: "draft",
          title: "The sofa arrived torn",
        })
        .returning(),
    );

    const { trainingId } = world.refunds;

    await world.db
      .update(tables.teamsTrainings)
      .set({ situationId: situation.id })
      .where(eq(tables.teamsTrainings.id, trainingId));

    const to = some({ groupIds: [world.groupId("Support")] });

    const answers = await Promise.all([
      giveTo("leo", to),
      giveTo("leo", to, { what: { kind: "situation", situationId: situation.id } }),
    ]);

    const refused = { reason: "notTested", status: "refused" };

    expect(answers).toStrictEqual([refused, refused]);
  });
});

describe("somebody who starts on Monday, on the Saturday before", () => {
  const SATURDAY = new Date("2026-12-26T15:00:00Z");
  const MONDAY = new Date("2026-12-28");

  beforeEach(() => {
    vi.useFakeTimers({ now: SATURDAY, toFake: ["Date"] });
  });

  it("can be given a course now, has it from their first day, and never late", async () => {
    const world = await makeTeamsWorld();
    const { db, people, refunds } = world;
    const { id: personId } = people.carla;

    await db
      .update(tables.teamsPeople)
      .set({ firstDay: MONDAY })
      .where(eq(tables.teamsPeople.id, personId));

    await db.delete(tables.teamsStays).where(eq(tables.teamsStays.personId, personId));
    await db.delete(tables.teamsWorks).where(eq(tables.teamsWorks.personId, personId));

    const what = { kind: "training", trainingId: refunds.trainingId };
    const to = some({ personIds: [personId] });
    const preview = () => get(world, { capability: previewGiving, sent: { to, what } });
    const page = () => get(world, { capability: seePerson, sent: { personId } });

    await expect(preview()).resolves.toMatchObject({
      people: 0,
      starting: [{ firstDay: MONDAY, hasIt: false, name: "Carla Mendes" }],
    });

    await get(world, {
      capability: give,
      sent: { by: { day: "2027-01-04", kind: "day" }, to, what, whoeverJoins: false },
    });

    await expect(preview()).resolves.toMatchObject({ starting: [{ hasIt: true }] });

    const before = await page();

    expect(before.firstDay).toStrictEqual(MONDAY);
    expect(before.waits.map(({ title }) => title)).toContain("Refunds after 30 days");
    expect(before.works).toStrictEqual([]);

    vi.setSystemTime(new Date("2026-12-28T15:00:00Z"));

    await database.transaction((tx) =>
      openWaitingStays(tx, { now: new Date(), organizationId: world.organizationId }),
    );

    const after = await page();
    const given = after.works.find(({ title }) => title === "Refunds after 30 days");

    expect(after.waits).toStrictEqual([]);
    expect(given?.dueOn).toStrictEqual(new Date("2027-01-04"));
  });

  it("says on the page of somebody invited what they were given, before they're in", async () => {
    const world = await makeTeamsWorld();
    const { refunds } = world;
    const { person } = await invitePerson(world);

    await get(world, {
      capability: give,
      sent: {
        by: { day: "2027-01-04", kind: "day" },
        to: some({ personIds: [person.id] }),
        what: { kind: "training", trainingId: refunds.trainingId },
        whoeverJoins: false,
      },
    });

    const { firstDay, waits, works } = await get(world, {
      capability: seePerson,
      sent: { personId: person.id },
    });

    expect(firstDay).toBeNull();
    expect(works).toStrictEqual([]);
    expect(waits.map(({ title }) => title)).toContain("Refunds after 30 days");
  });

  it("isn't the day anybody is told, so whoever is there has a week from Monday", async () => {
    const world = await makeTeamsWorld();
    const what = { kind: "training", trainingId: world.refunds.trainingId };
    const { toldOn } = await get(world, { capability: listTargets });

    expect(toldOn).toStrictEqual(MONDAY);

    await get(world, {
      capability: give,
      sent: {
        by: { days: 0, kind: "daysIn" },
        to: some({ groupIds: [world.groupId("Warehouse")] }),
        what,
        whoeverJoins: true,
      },
    });

    const works = await world.db.query.teamsWorks.findMany({
      where: { personId: world.people.carla.id, trainingId: world.refunds.trainingId },
    });

    expect(works.map(({ dueOn }) => dueOn)).toStrictEqual([new Date("2027-01-04")]);
  });
});

describe("people a company added who can't come in yet", () => {
  it("counts them before the plan starts, wherever a course is about to be given", async () => {
    const world = await makeTeamsWorld();
    const { trainingId } = world.refunds;
    const everyone = { kind: "everyone" };

    const read = async () => {
      const targets = await get(world, { capability: listTargets });

      const preview = await get(world, {
        capability: previewGiving,
        sent: { to: everyone, what: { kind: "training", trainingId } },
      });

      const { all, done } = await get(world, { capability: readRequired, sent: { trainingId } });
      return { all, arriving: preview.arriving, done, everyone: targets.everyone ?? 0 };
    };

    await get(world, {
      capability: give,
      sent: { by: null, to: everyone, what: { kind: "training", trainingId }, whoeverJoins: true },
    });

    const before = await read();

    await world.db.insert(tables.teamsPeople).values([
      { approvedAt: new Date(), email: anEmail(), name: "Uwe Bauer" },
      { approvedAt: new Date(), email: anEmail(), name: "Kevin Schmidt" },
      { approvedAt: new Date(), email: anEmail(), firstDay: new Date(FAR), name: "Starts Later" },
    ]);

    // Nobody is behind on a course before their first day.
    await expect(read()).resolves.toStrictEqual({
      ...before,
      all: before.all + 2,
      arriving: before.arriving + 3,
      everyone: before.everyone + 3,
    });
  });
});
