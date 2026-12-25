import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ask, get } from "../_test-utils/ask-teams";
import { innerTeams } from "../_test-utils/capabilities";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { listRequired } from "../required/list-required";
import { findReachedPeople, giveMissing } from "../work/give-missing";
import { correctProof } from "./correct-proof";
import {
  addPastTraining,
  listPastLists,
  readPastTraining,
  undoPastTraining,
} from "./past-training";

const START = innerTeams("startPastTraining");
const startedSchema = z.object({ id: z.string() });

const NOW = new Date();
const YEAR = NOW.getUTCFullYear();

const ROWS = [
  ["Name", "Course", "Completed", "Expires", "Instructor"],
  ["Nina Park", "Forklift license", `${YEAR - 1}-10-04`, `${YEAR + 2}-10-04`, "Sam Okafor"],
  ["Noah Fischer", "Forklift license", `${YEAR - 1}-10-04`, "", "Sam Okafor"],
  ["Marcus Lee", "First aid", `${YEAR - 1}-06-10`, `${YEAR + 1}-06-10`, "Hudson Safety School"],
  ["Paula Nobody", "First aid", `${YEAR - 1}-06-10`, "", ""],
];

async function start(world: TeamsWorld, rows = ROWS) {
  const started = await get(world, {
    capability: START,
    sent: { fileName: "Safety 2025.csv", rows },
  });

  return startedSchema.parse(started).id;
}

async function giveForklifts(world: TeamsWorld) {
  const { trainingId } = world.forklifts;

  const assignment = foundRow(
    await world.db
      .insert(tables.teamsAssignments)
      .values({ everyMonths: 36, forEveryone: true, kind: "training", trainingId })
      .returning(),
  );

  const personIds = await findReachedPeople(world.db, assignment.id);

  await db.transaction((tx) =>
    giveMissing(tx, { now: NOW, organizationId: world.organizationId, personIds }),
  );

  return trainingId;
}

describe("last year's training", () => {
  it("comes in whole, marked as from before, and nobody it covers is asked again", async () => {
    const world = await makeTeamsWorld();
    const trainingId = await giveForklifts(world);
    const listId = await start(world);
    const plan = await get(world, { capability: readPastTraining, sent: { listId } });

    expect(plan).toMatchObject({ doubts: [], isAdded: false, strangers: ["Paula Nobody"] });

    const keyOf = (title: string) => plan.kinds.find((kind) => kind.title === title)?.key ?? "";

    const places = { [keyOf("First aid")]: null, [keyOf("Forklift license")]: trainingId };
    const add = () => ask(world, { capability: addPastTraining, sent: { listId, places } });

    const answers = await Promise.all([add(), add()]);

    expect(answers.map(({ status }) => status).toSorted()).toStrictEqual(["ready", "refused"]);

    const proofs = await world.db.query.teamsProofs.findMany({
      orderBy: { personName: "asc" },
      where: { importId: listId },
    });

    expect(proofs).toMatchObject([
      { cardId: null, personName: "Marcus Lee", title: "First aid", trainingId: null },
      {
        cardId: "us-forklifts",
        confirmedBy: "Maya Torres",
        fileName: "Safety 2025.csv",
        personName: "Nina Park",
        source: "beforeZoonk",
        taughtBy: "Sam Okafor",
        trainingId,
        validUntil: new Date(`${YEAR + 2}-10-04`),
        workId: null,
      },
      { personName: "Noah Fischer", validUntil: new Date(`${YEAR + 2}-10-04`) },
    ]);

    await expect(
      world.db.$count(
        tables.teamsWorks,
        matching.teamsWorks({
          personId: { in: [world.people.nina.id, world.people.noah.id] },
          trainingId,
        }),
      ),
    ).resolves.toBe(0);

    const { trainings } = await get(world, { capability: listRequired });

    expect(trainings.find(({ id }) => id === trainingId)).toMatchObject({ all: 10, done: 2 });
  });

  it("can be taken back whole for 30 days, and never after", async () => {
    const world = await makeTeamsWorld();
    const trainingId = await giveForklifts(world);
    const listId = await start(world);
    const { kinds } = await get(world, { capability: readPastTraining, sent: { listId } });
    const places = Object.fromEntries(kinds.map(({ key }) => [key, trainingId]));

    await get(world, { capability: addPastTraining, sent: { listId, places } });

    await expect(get(world, { capability: listPastLists })).resolves.toMatchObject([
      { id: listId, records: 3 },
    ]);

    await world.db
      .update(tables.teamsImports)
      .set({ appliedAt: new Date(NOW.getTime() - 31 * 86_400_000) })
      .where(eq(tables.teamsImports.id, listId));

    await expect(get(world, { capability: listPastLists })).resolves.toStrictEqual([]);

    await expect(
      ask(world, { capability: undoPastTraining, sent: { listId } }),
    ).resolves.toStrictEqual({ reason: "tooLate", status: "refused" });

    await world.db
      .update(tables.teamsImports)
      .set({ appliedAt: NOW })
      .where(eq(tables.teamsImports.id, listId));

    const { id: assignmentId } = foundRow(
      await world.db.query.teamsAssignments.findFirst({ where: { trainingId } }),
    );

    // The license in the file was about to end, so another round came.
    await world.db
      .insert(tables.teamsWorks)
      .values({
        assignmentId,
        dueOn: new Date(`${YEAR + 2}-10-04`),
        kind: "training",
        personId: world.people.nina.id,
        trainingId,
      });

    await expect(
      get(world, { capability: undoPastTraining, sent: { listId } }),
    ).resolves.toStrictEqual({ removed: 3 });

    await expect(
      ask(world, { capability: undoPastTraining, sent: { listId } }),
    ).resolves.toStrictEqual({ reason: "tooLate", status: "refused" });

    // Asked of her like of everybody who never took it: this one has no day.
    await expect(
      world.db.query.teamsWorks.findMany({
        columns: { dueOn: true },
        where: { personId: world.people.nina.id, trainingId },
      }),
    ).resolves.toStrictEqual([{ dueOn: null }]);
  });

  it("keeps the last day somebody read off the paper when its day was typed wrong, and moves one we worked out", async () => {
    const world = await makeTeamsWorld();
    const trainingId = await giveForklifts(world);

    const listId = await start(world, [
      ...ROWS.slice(0, 3),
      ["Marcus Lee", "First aid", `${YEAR - 2}-10-04`, `${YEAR - 1}-10-04`, ""],
    ]);

    const { kinds } = await get(world, { capability: readPastTraining, sent: { listId } });

    const places = Object.fromEntries(
      kinds.map(({ key, title }) => [key, title === "First aid" ? null : trainingId]),
    );

    await get(world, { capability: addPastTraining, sent: { listId, places } });

    const proofOf = (persona: Persona) =>
      world.db.query.teamsProofs
        .findFirst({
          where: { correctedBy: false, personId: world.people[persona].id, source: "beforeZoonk" },
        })
        .then(foundRow);

    const correct = async (persona: Persona, doneOn = `${YEAR - 1}-11-04`) => {
      const { id: proofId } = await proofOf(persona);
      const sent = { changes: { doneOn }, proofId, why: "It was in November" };
      return ask(world, { capability: correctProof, sent });
    };

    await correct("nina");
    await correct("noah");

    const doneOn = new Date(`${YEAR - 1}-11-04`);
    const [given, workedOut] = [`${YEAR + 2}-10-04`, `${YEAR + 2}-11-04`];

    await expect(proofOf("nina")).resolves.toMatchObject({ doneOn, validUntil: new Date(given) });

    await expect(proofOf("noah")).resolves.toMatchObject({
      doneOn,
      validUntil: new Date(workedOut),
    });

    await correct("nina", `${YEAR - 1}-12-04`);

    await expect(proofOf("nina")).resolves.toMatchObject({ validUntil: new Date(given) });

    await expect(correct("marcus")).resolves.toStrictEqual({
      reason: "afterItsEnd",
      status: "refused",
    });

    // One corrected is still one.
    await expect(get(world, { capability: listPastLists })).resolves.toMatchObject([
      { id: listId, records: 3 },
    ]);

    await expect(
      get(world, { capability: undoPastTraining, sent: { listId } }),
    ).resolves.toStrictEqual({ removed: 3 });

    await expect(
      world.db.$count(tables.teamsProofs, eq(tables.teamsProofs.importId, listId)),
    ).resolves.toBe(0);
  });

  it("can’t be put on another company’s training, or added with no day at all", async () => {
    const [world, other] = await Promise.all([makeTeamsWorld(), makeTeamsWorld()]);
    const listId = await start(world);
    const { kinds } = await get(world, { capability: readPastTraining, sent: { listId } });

    await expect(
      ask(world, {
        capability: addPastTraining,
        sent: { listId, places: { [kinds[0]?.key ?? ""]: other.forklifts.trainingId } },
      }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      get(world, { capability: readPastTraining, sent: { listId } }),
    ).resolves.toMatchObject({ isAdded: false });

    await expect(
      ask(world, { capability: START, sent: { fileName: null, rows: [["Name"], ["Nina Park"]] } }),
    ).resolves.toStrictEqual({ reason: "noDays", status: "refused" });

    await expect(
      ask(world, { capability: readPastTraining, sent: { listId: randomUUID() } }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
