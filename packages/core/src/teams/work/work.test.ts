import { randomUUID } from "node:crypto";
import { type TeamsAssignment, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { beforeAll, describe, expect, it } from "vitest";
import { endContracts } from "../../_test-utils/contract-fixture";
import { findLawCard } from "../../requirements/requirements";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { readKeptLaw } from "./_utils/kept-law";
import { findReachedPeople } from "./find-reached-people";
import { finishWork, startWork } from "./finish-work";
import { giveMissing } from "./give-missing";
import { type WorkFacts } from "./work-facts";

const NOW = new Date("2026-04-08T15:00:00.000Z");
const TODAY = new Date("2026-04-08");
const LESSONS = 2;

async function makeTraining(
  world: TeamsWorld,
  {
    hasLessons = true,
    ...attrs
  }: {
    cardId?: string;
    hasLessons?: boolean;
    mark?: number;
    policyHash?: string;
    situationId?: string;
  } = {},
) {
  const training = foundRow(
    await world.db
      .insert(tables.teamsTrainings)
      .values({ state: "ready", title: `How we work ${randomUUID()}`, ...attrs })
      .returning(),
  );

  if (hasLessons) {
    await world.db
      .insert(tables.teamsEditions)
      .values({ courseId: randomUUID(), language: "en", readyAt: NOW, trainingId: training.id });
  }

  return training;
}

async function give(
  world: TeamsWorld,
  { group, ...attrs }: Partial<TeamsAssignment> & { group?: "Support" | "Warehouse" },
) {
  const { signature: _, ...data } = { signature: null, ...attrs };

  const assignment = foundRow(
    await world.db
      .insert(tables.teamsAssignments)
      .values({ forEveryone: !group, kind: "training", ...data })
      .returning(),
  );

  if (group) {
    await world.db
      .insert(tables.teamsAssignmentTargets)
      .values({ assignmentId: assignment.id, groupId: world.groupId(group) });
  }

  return assignment;
}

/** What came to be theirs. */
async function giveTo(world: TeamsWorld, personIds: readonly string[], now = NOW) {
  const listTheirs = () =>
    world.db.query.teamsWorks.findMany({
      orderBy: { id: "asc" },
      where: { personId: { in: [...personIds] } },
    });

  const had = new Set((await listTheirs()).map(({ id }) => id));

  await db.transaction((tx) =>
    giveMissing(tx, { now, organizationId: world.organizationId, personIds }),
  );

  return (await listTheirs()).filter(({ id }) => !had.has(id));
}

async function giveToAll(world: TeamsWorld, assignmentId: string) {
  return giveTo(world, await findReachedPeople(world.db, assignmentId));
}

function finish(world: TeamsWorld, workId: string, facts?: WorkFacts) {
  return db.transaction((tx) =>
    finishWork(tx, { facts, now: NOW, organizationId: world.organizationId, workId }),
  );
}

async function openWork(
  world: TeamsWorld,
  { persona, trainingId }: { persona: Persona; trainingId: string },
) {
  const work = foundRow(
    await world.db.query.teamsWorks.findFirst({
      where: { doneOn: { isNull: true }, personId: world.people[persona].id, trainingId },
    }),
  );

  return work.id;
}

async function readLessons(
  world: TeamsWorld,
  { persona, trainingId, workId }: { persona: Persona; trainingId: string; workId: string },
) {
  await db.transaction((tx) =>
    startWork(tx, {
      language: "en",
      now: NOW,
      organizationId: world.organizationId,
      plannedMinutes: 15,
      workId,
    }),
  );

  await world.db
    .insert(tables.teamsOwnParts)
    .values(
      Array.from({ length: LESSONS }, (_, position) => ({
        doneAt: NOW,
        language: "en",
        lessonId: randomUUID(),
        lessonVersion: 1,
        position,
        seconds: 200,
        signedInWith: "google",
        textHash: `words-${position}`,
        trainingId,
        userId: world.people[persona].userId,
        workId,
      })),
    );
}

describe("giving something", () => {
  let world: TeamsWorld;

  beforeAll(async () => {
    world = await makeTeamsWorld();
  });

  it("twice in the same second makes one work for each person, by the sooner day", async () => {
    const training = await makeTraining(world);

    const [everyone, support] = await Promise.all([
      give(world, { dueOn: new Date("2026-04-30"), trainingId: training.id }),
      give(world, { dueOn: new Date("2026-04-20"), group: "Support", trainingId: training.id }),
    ]);

    await Promise.all([giveToAll(world, everyone.id), giveToAll(world, support.id)]);

    const works = await world.db.query.teamsWorks.findMany({ where: { trainingId: training.id } });
    const nina = works.filter(({ personId }) => personId === world.people.nina.id);
    const carla = works.filter(({ personId }) => personId === world.people.carla.id);

    expect(works).toHaveLength(10);
    expect(nina).toMatchObject([{ assignmentId: support.id, dueOn: new Date("2026-04-20") }]);
    expect(carla).toMatchObject([{ assignmentId: everyone.id, dueOn: new Date("2026-04-30") }]);
  });

  it("goes on by the other one when one stops, and leaves the list when nothing is left", async () => {
    const training = await makeTraining(world);
    const everyone = await give(world, { trainingId: training.id });

    const support = await give(world, {
      dueOn: new Date("2026-04-20"),
      group: "Support",
      trainingId: training.id,
    });

    await giveToAll(world, everyone.id);

    const stop = async (id: string) => {
      const reached = await findReachedPeople(world.db, id);

      await world.db
        .update(tables.teamsAssignments)
        .set({ stoppedAt: NOW })
        .where(eq(tables.teamsAssignments.id, id));

      await giveTo(world, reached);
    };

    const ninas = () =>
      world.db.query.teamsWorks.findMany({
        where: { personId: world.people.nina.id, trainingId: training.id },
      });

    await expect(ninas()).resolves.toMatchObject([{ assignmentId: support.id }]);

    await stop(support.id);

    await expect(ninas()).resolves.toMatchObject([{ assignmentId: everyone.id, dueOn: null }]);

    await stop(everyone.id);

    await expect(ninas()).resolves.toStrictEqual([]);
  });

  it("waits for whoever is away, and skips whoever left or waits for a yes", async () => {
    const training = await makeTraining(world);
    const { former, marcus, waiting } = world.people;

    await world.db
      .update(tables.teamsPeople)
      .set({ awayFrom: new Date("2026-04-01") })
      .where(eq(tables.teamsPeople.id, marcus.id));

    await give(world, { trainingId: training.id });
    const given = await giveTo(world, [former.id, marcus.id, waiting.id]);

    expect(given).toStrictEqual([]);
  });

  it("stops when the plan ended or the company closed, and what's there stays", async () => {
    const other = await makeTeamsWorld();
    const { db: client, organizationId, people } = other;
    const there = await client.$count(tables.teamsWorks);
    const training = await makeTraining(other);

    await give(other, { trainingId: training.id });

    await endContracts(organizationId);

    await expect(giveTo(other, [people.nina.id])).resolves.toStrictEqual([]);

    await endContracts(organizationId, false);
    await client.update(tables.teamsCompanies).set({ closedAt: NOW });

    await expect(giveTo(other, [people.nina.id])).resolves.toStrictEqual([]);
    await expect(client.$count(tables.teamsWorks)).resolves.toBe(there);

    await client.update(tables.teamsCompanies).set({ closedAt: null });

    await expect(giveTo(other, [people.nina.id])).resolves.toHaveLength(1);
  });

  it("never reaches a course that isn't ready", async () => {
    const training = await makeTraining(world);

    await world.db
      .update(tables.teamsTrainings)
      .set({ state: "draft" })
      .where(eq(tables.teamsTrainings.id, training.id));

    await give(world, { trainingId: training.id });

    const given = await giveTo(world, [world.people.nina.id]);

    expect(given.filter(({ trainingId }) => trainingId === training.id)).toStrictEqual([]);
  });
});

describe("finishing something", () => {
  let world: TeamsWorld;

  beforeAll(async () => {
    world = await makeTeamsWorld();
  });

  async function givenTo(
    persona: Persona,
    attrs: Parameters<typeof makeTraining>[1] = {},
    assigned: Partial<TeamsAssignment> = {},
  ) {
    const training = await makeTraining(world, attrs);
    const assignment = await give(world, { ...assigned, trainingId: training.id });
    await giveTo(world, [world.people[persona].id]);

    return {
      assignment,
      persona,
      training,
      trainingId: training.id,
      workId: await openWork(world, { persona, trainingId: training.id }),
    };
  }

  it("by two devices at once is done once, with one proof that says it all", async () => {
    const given = await givenTo("nina", {}, { everyMonths: 12 });
    await readLessons(world, given);

    const answers = await Promise.all([finish(world, given.workId), finish(world, given.workId)]);
    const proofs = await world.db.query.teamsProofs.findMany({ where: { workId: given.workId } });

    expect(proofs).toMatchObject([
      {
        cardId: null,
        correctsId: null,
        doneOn: TODAY,
        keepUntil: null,
        language: "en",
        minimumMet: null,
        personName: "Nina Park",
        plannedMinutes: 15,
        result: null,
        signedInWith: "google",
        source: "here",
        startedOn: TODAY,
        textHashes: ["words-0", "words-1"],
        title: given.training.title,
        trainingVersion: 1,
        validUntil: new Date("2027-04-08"),
        withoutPractice: false,
      },
    ]);

    expect(answers).toStrictEqual([
      { proofId: proofs[0]?.id, status: "done" },
      { proofId: proofs[0]?.id, status: "done" },
    ]);
  });

  it("waits for every part, whatever order they end in, and a test once passed stays passed", async () => {
    const situation = foundRow(
      await world.db
        .insert(tables.teamsSituations)
        .values({ channels: ["phone"], language: "en", page: {}, title: "The sofa arrived torn" })
        .returning(),
    );

    const given = await givenTo("noah", {
      mark: 80,
      policyHash: await keepPolicy(),
      situationId: situation.id,
    });

    await expect(finish(world, given.workId, { check: { passed: false } })).resolves.toStrictEqual({
      status: "open",
      waitsFor: ["practice", "lessons", "check", "signature"],
    });

    await finish(world, given.workId, { check: { passed: true } });
    await finish(world, given.workId, { check: { passed: false }, practiced: true });
    await readLessons(world, given);

    await expect(finish(world, given.workId)).resolves.toStrictEqual({
      status: "open",
      waitsFor: ["signature"],
    });

    const signature = {
      at: NOW.toISOString(),
      how: "tap",
      language: "en",
      name: "Noah Fischer",
      on: toIsoDay(TODAY),
      signedInWith: null,
    } as const;

    // Words they were never shown aren't signed.
    await expect(
      finish(world, given.workId, { signature: { policy: { ...signature, textHash: "other" } } }),
    ).resolves.toMatchObject({ waitsFor: ["signature"] });

    await expect(
      finish(world, given.workId, {
        signature: { policy: { ...signature, textHash: given.training.policyHash ?? "" } },
      }),
    ).resolves.toMatchObject({ status: "done" });

    await expect(
      world.db.query.teamsWorks.findFirst({ where: { id: given.workId } }),
    ).resolves.toMatchObject({ doneOn: TODAY, practicedOn: TODAY, result: "passed" });
  });

  async function keepPolicy() {
    const hash = `policy-${randomUUID()}`;

    await world.db
      .insert(tables.teamsTexts)
      .values({ hash, kind: "policy", language: "en", words: "We don't tolerate it" });

    return hash;
  }

  it("ends a course whose practice was turned off, and the proof says so", async () => {
    const situation = foundRow(
      await world.db
        .insert(tables.teamsSituations)
        .values({ channels: ["phone", "chat"], language: "en", page: {}, title: "A refund" })
        .returning(),
    );

    const given = await givenTo("priya", { situationId: situation.id });
    await readLessons(world, given);

    await expect(finish(world, given.workId)).resolves.toMatchObject({ waitsFor: ["practice"] });

    await world.db.update(tables.teamsCompanies).set({ callsOn: false });

    await expect(finish(world, given.workId)).resolves.toMatchObject({ waitsFor: ["practice"] });

    await world.db.update(tables.teamsCompanies).set({ chatsOn: false });

    await expect(finish(world, given.workId)).resolves.toMatchObject({ status: "done" });

    await world.db.update(tables.teamsCompanies).set({ callsOn: true, chatsOn: true });

    await expect(
      world.db.query.teamsProofs.findFirst({ where: { workId: given.workId } }),
    ).resolves.toMatchObject({ withoutPractice: true });
  });

  it("keeps the version they started, then gives them what changed since", async () => {
    const given = await givenTo("leo");
    await readLessons(world, given);

    await world.db
      .update(tables.teamsTrainings)
      .set({ version: 2 })
      .where(eq(tables.teamsTrainings.id, given.trainingId));

    const news = await give(world, {
      kind: "news",
      newsVersion: 2,
      trainingId: given.trainingId,
      words: "Refunds now take 45 days",
    });

    await giveToAll(world, news.id);

    const newsOf = (persona: Persona) =>
      world.db.query.teamsWorks.findFirst({
        where: { assignmentId: news.id, personId: world.people[persona].id },
      });

    await expect(newsOf("leo")).resolves.toBeUndefined();

    await finish(world, given.workId);

    await expect(
      world.db.query.teamsProofs.findFirst({ where: { workId: given.workId } }),
    ).resolves.toMatchObject({ trainingVersion: 1 });

    const told = await newsOf("leo");

    await expect(newsOf("nina")).resolves.toBeUndefined();

    await expect(finish(world, told?.id ?? "", { ticked: true })).resolves.toMatchObject({
      proofId: null,
      status: "done",
    });

    await giveToAll(world, news.id);

    await expect(
      world.db.$count(
        tables.teamsWorks,
        matching.teamsWorks({ assignmentId: news.id, personId: world.people.leo.id }),
      ),
    ).resolves.toBe(1);
  });

  it("is a day in the room for what's only taught in person, and somebody's word for a task", async () => {
    const taught = await givenTo("carla", { hasLessons: false });

    await expect(finish(world, taught.workId)).resolves.toMatchObject({ waitsFor: ["inPerson"] });

    await finish(world, taught.workId, {
      taught: { at: "Albany", by: "Sam Okafor", on: new Date("2026-04-07") },
    });

    await expect(
      world.db.query.teamsProofs.findFirst({ where: { workId: taught.workId } }),
    ).resolves.toMatchObject({ source: "inPerson", taughtAt: "Albany", taughtBy: "Sam Okafor" });

    const task = await give(world, {
      checkerId: world.people.elena.id,
      kind: "task",
      words: "Listen to three calls",
    });

    const [given] = await giveTo(world, [world.people.carla.id]);

    expect(given?.assignmentId).toBe(task.id);

    await expect(finish(world, given?.id ?? "", { ticked: true })).resolves.toMatchObject({
      waitsFor: ["confirmation"],
    });

    await expect(
      finish(world, given?.id ?? "", { confirmedById: world.people.elena.id }),
    ).resolves.toStrictEqual({ proofId: null, status: "done" });
  });

  it("answers another company's work as if it weren't there", async () => {
    const other = await makeTeamsWorld();

    await expect(finish(other, world.refunds.workOf("nina"))).resolves.toStrictEqual({
      status: "notFound",
    });
  });
});

describe("the law a training answers", () => {
  it("is good and kept for as long as it wants where the company is, with the card’s words", async () => {
    const world = await makeTeamsWorld();
    const card = findLawCard("us-harassment-connecticut-delaware-maine");
    const training = await makeTraining(world, { cardId: card?.id });
    const trainingId = training.id;

    await give(world, { trainingId });
    await giveTo(world, [world.people.nina.id, world.people.noah.id]);

    const finishIn = async (region: string, persona: Persona) => {
      await world.db.update(tables.teamsCompanies).set({ region });
      const workId = await openWork(world, { persona, trainingId });
      await readLessons(world, { persona, trainingId, workId });
      await finish(world, workId);
      return world.db.query.teamsProofs.findFirst({ where: { workId } }).then(foundRow);
    };

    const delaware = await finishIn("DE", "nina");
    const maine = await finishIn("ME", "noah");

    expect(delaware).toMatchObject({ keepUntil: null, validUntil: new Date("2028-04-08") });
    expect(maine).toMatchObject({ keepUntil: new Date("2029-04-08"), validUntil: null });

    const kept = foundRow(
      await world.db.query.teamsTexts.findFirst({
        where: { hash: maine.cardHash ?? "", kind: "card" },
      }),
    );

    // What Connecticut or Delaware ask is nobody's in Maine.
    expect(readKeptLaw(kept.words)).toMatchObject({
      law: { name: "Maine Statutes, title 26, 807" },
      place: { country: "US", region: "ME" },
    });
  });

  it("gives heights a proof of the day, the sheet and the two years, with no course", async () => {
    const world = await makeTeamsWorld();
    await world.db.update(tables.teamsCompanies).set({ country: "BR", region: null });

    const training = await makeTraining(world, { cardId: "br-heights", hasLessons: false });
    await give(world, { everyMonths: 24, trainingId: training.id });
    await giveTo(world, [world.people.carla.id]);
    const workId = await openWork(world, { persona: "carla", trainingId: training.id });

    await expect(
      finish(world, workId, {
        taught: { at: "Curitiba", by: "Sam Okafor", on: new Date("2026-04-07") },
      }),
    ).resolves.toStrictEqual({ status: "open", waitsFor: ["signedSheet"] });

    // The photo of the sheet comes in weeks later, and changes no day.
    const later = new Date("2026-05-20T15:00:00.000Z");

    await db.transaction((tx) =>
      finishWork(tx, {
        facts: {
          signature: { sheet: { cameOn: toIsoDay(later), fileUrl: "https://files.example/s.jpg" } },
        },
        now: later,
        organizationId: world.organizationId,
        workId,
      }),
    );

    const taughtOn = new Date("2026-04-07");

    await expect(
      world.db.query.teamsProofs.findFirst({ where: { workId } }),
    ).resolves.toMatchObject({
      cardId: "br-heights",
      doneOn: taughtOn,
      fileUrl: "https://files.example/s.jpg",
      source: "inPerson",
      startedOn: taughtOn,
      taughtOn,
      validUntil: new Date("2028-04-07"),
    });

    await expect(
      world.db.query.teamsWorks.findFirst({ where: { id: workId } }),
    ).resolves.toMatchObject({ doneOn: taughtOn, recordedOn: new Date("2026-05-20") });

    // The next round comes a month before those two years are over, by the same day.
    const [next] = await giveTo(world, [world.people.carla.id], new Date("2028-03-08T15:00:00Z"));

    expect(next?.dueOn).toStrictEqual(new Date("2028-04-07"));
  });
});
