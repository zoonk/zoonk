import { randomUUID } from "node:crypto";
import { asc, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { anEmail } from "../_test-utils/an-email";
import { ask, get } from "../_test-utils/ask-teams";
import { innerTeams } from "../_test-utils/capabilities";
import { makeGermanWorld } from "../_test-utils/german-world";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { readPeopleList } from "../joining/people-list";
import { addLaw } from "../required/add-law";
import { listRequired } from "../required/list-required";
import { findReachedPeople } from "../work/find-reached-people";
import { giveMissing } from "../work/give-missing";
import { correctProof } from "./correct-proof";
import { keepPastList, startStrangers } from "./keep-past-list";
import { listPastLists } from "./list-past-lists";
import { addPastTraining, readPastTraining, sayWhoIsOnList } from "./past-training";
import { undoPastTraining } from "./undo-past-training";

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
    sent: { fileName: "Safety 2025.csv", sheets: [{ name: null, rows }] },
  });

  return startedSchema.parse(started).id;
}

async function readAdded(world: TeamsWorld) {
  return (await get(world, { capability: listPastLists })).added;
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

const readWaiting = async (world: TeamsWorld) =>
  (await get(world, { capability: listPastLists })).waiting;

describe("records of people the company doesn't have", () => {
  it("wait by name when the others are added, and count once their people are there", async () => {
    const world = await makeTeamsWorld();
    const listId = await start(world);

    await get(world, { capability: addPastTraining, sent: { listId, places: {} } });

    const [waiting] = await readWaiting(world);

    expect(waiting).toMatchObject({ fileName: "Safety 2025.csv", people: 1 });

    const { id: peopleId } = await get(world, {
      capability: startStrangers,
      sent: { listId: waiting?.id },
    });

    const people = await get(world, { capability: readPeopleList, sent: { listId: peopleId } });

    expect(people.needEmail.map(({ name }) => name)).toStrictEqual(["Paula Nobody"]);

    await world.db
      .insert(tables.teamsPeople)
      .values({ approvedAt: NOW, email: anEmail(), name: "Paula Nobody" });

    const later = await get(world, { capability: readPastTraining, sent: { listId: waiting?.id } });

    expect(later).toMatchObject({ isKept: true, strangers: [] });

    expect(later.kinds.flatMap(({ takers }) => takers.map(({ name }) => name))).toStrictEqual([
      "Paula Nobody",
    ]);

    const places = Object.fromEntries(later.kinds.map(({ key }) => [key, null]));

    await expect(
      get(world, { capability: addPastTraining, sent: { listId: waiting?.id, places } }),
    ).resolves.toStrictEqual({ added: 1 });

    await expect(readWaiting(world)).resolves.toStrictEqual([]);
  });

  it("count for whoever somebody says they are, and never for somebody who left", async () => {
    const world = await makeTeamsWorld();
    const { former, noah } = world.people;
    const listId = await start(world);
    const strangerId = "paula nobody";

    const say = (personId: string) =>
      ask(world, { capability: sayWhoIsOnList, sent: { listId, personId, strangerId } });

    await expect(say(former.id)).resolves.toStrictEqual({ status: "notFound" });
    await expect(say(noah.id)).resolves.toMatchObject({ status: "ready" });

    const plan = await get(world, { capability: readPastTraining, sent: { listId } });
    const places = Object.fromEntries(plan.kinds.map(({ key }) => [key, null]));

    expect(plan.strangers).toStrictEqual([]);

    await expect(
      get(world, { capability: addPastTraining, sent: { listId, places } }),
    ).resolves.toStrictEqual({ added: 4 });

    await expect(say(noah.id)).resolves.toStrictEqual({
      reason: "alreadyAdded",
      status: "refused",
    });
  });

  it("are kept only when somebody says so, until they say no", async () => {
    const world = await makeTeamsWorld();
    const [header = [], ...lines] = ROWS;
    const listId = await start(world, [header, ...lines.slice(-1)]);

    await expect(readWaiting(world)).resolves.toStrictEqual([]);

    await get(world, { capability: keepPastList, sent: { isKept: true, listId } });

    await expect(readWaiting(world)).resolves.toMatchObject([{ id: listId, people: 1 }]);

    await get(world, { capability: keepPastList, sent: { isKept: false, listId } });

    await expect(readWaiting(world)).resolves.toStrictEqual([]);
  });
});

describe("last year's training", () => {
  it("comes in whole, marked as from before, and nobody it covers is asked again", async () => {
    const world = await makeTeamsWorld();
    const trainingId = await giveForklifts(world);
    const listId = await start(world);
    const plan = await get(world, { capability: readPastTraining, sent: { listId } });

    expect(plan).toMatchObject({
      isAdded: false,
      strangers: [{ id: "paula nobody", name: "Paula Nobody" }],
    });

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

  it("adds each training of a sheet, with the day said for whoever is only ticked, and nobody taken out", async () => {
    const world = await makeTeamsWorld();
    const trainingId = await giveForklifts(world);

    const listId = await start(world, [
      ["Training log", "", "", ""],
      ["Name", "Forklifts", "First aid", "Notes"],
      ["Nina Park", `${YEAR - 1}-10-04`, "x", ""],
      ["Noah Fischer", `${YEAR - 1}-10-05`, "x", "On leave"],
      ["Marcus Lee", "", `${YEAR - 1}-06-10`, ""],
    ]);

    const read = () => get(world, { capability: readPastTraining, sent: { listId } });
    const { kinds, today, unread } = await read();
    const kindOf = (title: string) => foundRow(kinds.find((kind) => kind.title === title));
    const [aid, forklifts] = [kindOf("First aid"), kindOf("Forklifts")];
    const noah = aid.takers.find(({ name }) => name === "Noah Fischer");

    expect(unread).toStrictEqual(["Notes"]);
    expect(aid.takers.map(({ doneOn }) => doneOn)).toStrictEqual([null, null, `${YEAR - 1}-06-10`]);

    const add = (day: string) =>
      ask(world, {
        capability: addPastTraining,
        sent: {
          days: { [aid.key]: day },
          listId,
          out: [noah?.line ?? -1],
          places: { [aid.key]: null, [forklifts.key]: trainingId },
        },
      });

    await expect(add(`${YEAR + 1}-01-01`)).resolves.toStrictEqual({
      reason: "notYet",
      status: "refused",
    });

    await expect(add(today)).resolves.toMatchObject({ data: { added: 4 }, status: "ready" });

    const proofs = await world.db.query.teamsProofs.findMany({
      orderBy: (row) => [asc(row.title), asc(row.personName), asc(row.id)],
      where: { importId: listId },
    });

    expect(
      proofs.map(({ doneOn, personName, title }) => [title, personName, doneOn]),
    ).toStrictEqual([
      ["First aid", "Marcus Lee", new Date(`${YEAR - 1}-06-10`)],
      ["First aid", "Nina Park", new Date(today)],
      ["Forklifts", "Nina Park", new Date(`${YEAR - 1}-10-04`)],
      ["Forklifts", "Noah Fischer", new Date(`${YEAR - 1}-10-05`)],
    ]);

    // Its page says afterwards who was added, and not who was only on the list.
    await expect(read()).resolves.toMatchObject({
      isAdded: true,
      kinds: [],
      records: [
        { records: [{ name: "Marcus Lee" }, { name: "Nina Park" }], title: "First aid" },
        { records: [{ name: "Nina Park" }, { name: "Noah Fischer" }], title: "Forklifts" },
      ],
    });
  });

  it("can be taken back whole for 30 days, and never after", async () => {
    const world = await makeTeamsWorld();
    const trainingId = await giveForklifts(world);
    const listId = await start(world);
    const { kinds } = await get(world, { capability: readPastTraining, sent: { listId } });
    const places = Object.fromEntries(kinds.map(({ key }) => [key, trainingId]));

    await get(world, { capability: addPastTraining, sent: { listId, places } });

    await expect(readAdded(world)).resolves.toMatchObject([{ id: listId, records: 3 }]);

    await world.db
      .update(tables.teamsImports)
      .set({ appliedAt: new Date(NOW.getTime() - 31 * 86_400_000) })
      .where(eq(tables.teamsImports.id, listId));

    await expect(readAdded(world)).resolves.toStrictEqual([]);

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

  it("can be taken back on its day whatever a law asks, and after it only when nothing on it has to stay", async () => {
    const world = await makeTeamsWorld();

    const { id: trainingId } = await get(world, {
      capability: addLaw,
      sent: { cardId: "us-harassment-illinois", place: "US-IL", schedule: "chicago" },
    });

    const add = async (course: string, place: string | null) => {
      const listId = await start(world, [
        ["Name", "Course", "Completed"],
        ["Nina Park", course, `${YEAR - 1}-10-04`],
      ]);

      const { kinds } = await get(world, { capability: readPastTraining, sent: { listId } });
      const places = Object.fromEntries(kinds.map(({ key }) => [key, place]));
      await get(world, { capability: addPastTraining, sent: { listId, places } });
      return listId;
    };

    const dayAfter = (listId: string) =>
      world.db
        .update(tables.teamsImports)
        .set({ appliedAt: addDays(NOW, -1) })
        .where(eq(tables.teamsImports.id, listId));

    const undo = (listId: string) => ask(world, { capability: undoPastTraining, sent: { listId } });

    const readUndo = async (listId: string) =>
      (await get(world, { capability: readPastTraining, sent: { listId } })).undo;

    const today = await add("Harassment", trainingId);

    await expect(readUndo(today)).resolves.toBe("open");
    await expect(undo(today)).resolves.toMatchObject({ data: { removed: 1 } });

    const [asked, free] = [await add("Harassment", trainingId), await add("First aid", null)];
    await dayAfter(asked);
    await dayAfter(free);

    await expect(readUndo(asked)).resolves.toBe("lawAsks");

    await expect(undo(asked)).resolves.toStrictEqual({ reason: "lawAsks", status: "refused" });
    await expect(undo(free)).resolves.toMatchObject({ data: { removed: 1 } });

    // Its page has each record, to correct it there.
    await expect(
      get(world, { capability: readPastTraining, sent: { listId: asked } }),
    ).resolves.toMatchObject({ records: [{ records: [{ name: "Nina Park" }] }] });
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
    await expect(readAdded(world)).resolves.toMatchObject([{ id: listId, records: 3 }]);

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
      ask(world, {
        capability: START,
        sent: { fileName: null, sheets: [{ name: null, rows: [["Name"], ["Nina Park"]] }] },
      }),
    ).resolves.toStrictEqual({ reason: "noDays", status: "refused" });

    await expect(
      ask(world, { capability: readPastTraining, sent: { listId: randomUUID() } }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});

describe("a law with other dates for some of its people", () => {
  it("gives a record from a list the dates of most of them, when nobody said who somebody is", async () => {
    const { trainingId, world } = await makeGermanWorld();

    const listId = await start(world, [
      ["Name", "Unterweisung"],
      ["Nina Park", `${YEAR - 1}-10-04`],
    ]);

    await get(world, {
      capability: addPastTraining,
      sent: { listId, places: { unterweisung: trainingId } },
    });

    // Whoever is under 18 has it twice a year there, and the rest once.
    await expect(
      world.db.query.teamsProofs.findFirst({ where: { trainingId } }),
    ).resolves.toMatchObject({ validUntil: new Date(`${YEAR}-10-04`) });
  });
});

describe("somebody on two sheets of one list", () => {
  it("took a training once that day, also when the list comes twice at once", async () => {
    const world = await makeTeamsWorld();

    const rows = [
      ["Name", "Course", "Completed"],
      ["Nina Park", "First aid", `${YEAR - 1}-06-10`],
      ["Nina Park", "First aid", `${YEAR - 1}-06-10`],
      ["Nina Park", "First aid", `${YEAR - 1}-09-01`],
    ];

    const listIds = [await start(world, rows), await start(world, rows), await start(world, rows)];

    const { kinds } = await get(world, {
      capability: readPastTraining,
      sent: { listId: listIds[0] ?? "" },
    });

    const places = Object.fromEntries(kinds.map(({ key }) => [key, null]));

    const add = (listId: string) =>
      get(world, { capability: addPastTraining, sent: { listId, places } });

    const [first = "", ...others] = listIds;
    const atOnce = await Promise.all(others.map((listId) => add(listId)));

    expect(atOnce).toContainEqual({ added: 2 });
    expect(atOnce).toContainEqual({ added: 0 });

    await expect(add(first)).resolves.toStrictEqual({ added: 0 });
  });
});

describe("a law of the company’s place that a list names", () => {
  it("is what's offered, goes on the company's list when it's picked, and has the records", async () => {
    const world = await makeTeamsWorld();

    await world.db
      .update(tables.teamsCompanies)
      .set({ country: "BR", languages: ["pt"], region: "PE" });

    const listId = await start(world, [
      ["Nome", "Treinamento", "Data"],
      ["Nina Park", "NR-32", `10/03/${YEAR - 1}`],
      ["Noah Fischer", "NR-32", `10/03/${YEAR - 1}`],
      ["Nina Park", "LGPD", `12/05/${YEAR - 1}`],
      ["Nina Park", "Integração", `12/05/${YEAR - 1}`],
    ]);

    const { kinds, laws } = await get(world, { capability: readPastTraining, sent: { listId } });

    expect(new Map(kinds.map(({ suggestedId, title }) => [title, suggestedId]))).toStrictEqual(
      new Map([
        ["NR-32", "br-health-services"],
        ["Integração", null],
        ["LGPD", "br-personal-data"],
      ]),
    );

    expect(laws.map(({ cardId }) => cardId).toSorted()).toStrictEqual([
      "br-health-services",
      "br-personal-data",
    ]);

    const keyOf = (title: string) => kinds.find((kind) => kind.title === title)?.key ?? "";

    const add = (places: Record<string, string | null>) =>
      ask(world, { capability: addPastTraining, sent: { listId, places } });

    await expect(add({ [keyOf("NR-32")]: "us-forklifts" })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(
      add({ [keyOf("LGPD")]: null, [keyOf("NR-32")]: "br-health-services" }),
    ).resolves.toMatchObject({ data: { added: 3 } });

    const { trainings } = await get(world, { capability: listRequired });

    expect(trainings.filter(({ cardId }) => cardId?.startsWith("br-"))).toMatchObject([
      { cardId: "br-health-services", done: 2 },
    ]);

    await expect(
      world.db.query.teamsHistories.findMany({ where: { what: "addLaw" } }),
    ).resolves.toMatchObject([{ after: { cardId: "br-health-services" } }]);
  });
});
