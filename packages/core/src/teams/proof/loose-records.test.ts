import { eq, foundRow, matching, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { get } from "../_test-utils/ask-teams";
import { innerTeams } from "../_test-utils/capabilities";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { listRequired } from "../required/list-required";
import { readRequired } from "../required/read-required";
import { seePerson } from "../results/see-person";
import { readInspectorFile } from "./inspector";
import { countLooseRecords } from "./loose-records";
import { addPastTraining, readPastTraining } from "./past-training";
import { undoPastTraining } from "./undo-past-training";

const YEAR = new Date().getUTCFullYear();
const CONNECTICUT = "us-harassment-connecticut-delaware-maine";
const TITLE = "Harassment 2025";

const ROWS = [
  ["Name", "Course", "Completed", "Expires"],
  ["Nina Park", TITLE, `${YEAR - 1}-10-04`, ""],
  ["Noah Fischer", TITLE, `${YEAR - 1}-10-04`, `${YEAR - 1}-12-04`],
  ["Marcus Lee", "Ladders", `${YEAR - 1}-06-10`, ""],
];

/** Each kind on it for one training, or by its own name with none. */
async function addList(world: TeamsWorld, trainingId: string | null, rows = ROWS): Promise<string> {
  const started = await get(world, {
    capability: innerTeams("startPastTraining"),
    sent: { fileName: "2025.csv", sheets: [{ name: null, rows }] },
  });

  const { id: listId } = z.object({ id: z.string() }).parse(started);
  const { kinds } = await get(world, { capability: readPastTraining, sent: { listId } });
  const places = Object.fromEntries(kinds.map(({ key }) => [key, trainingId]));
  await get(world, { capability: addPastTraining, sent: { listId, places } });
  return listId;
}

/** Pasted before the company had the law's course. */
async function keepByName(world: TeamsWorld): Promise<string> {
  await world.db.update(tables.teamsCompanies).set({ region: "DE" });
  return addList(world, null);
}

async function addHarassment(world: TeamsWorld): Promise<string> {
  const [training] = await world.db
    .insert(tables.teamsTrainings)
    .values({ cardId: CONNECTICUT, state: "ready", title: "Sexual harassment at work" })
    .returning();

  return foundRow(training).id;
}

async function listFile(world: TeamsWorld) {
  const { trainings } = await get(world, { capability: readInspectorFile });

  return trainings.flatMap(({ isLoose, records, title }) =>
    records.map(({ name }) => ({ isLoose, name, title })),
  );
}

describe("records kept by their own name", () => {
  it("are on the person's page and in the proof, by that name", async () => {
    const world = await makeTeamsWorld();
    await keepByName(world);

    const file = await listFile(world);

    expect(file.filter(({ isLoose }) => isLoose)).toStrictEqual(
      expect.arrayContaining([
        { isLoose: true, name: "Marcus Lee", title: "Ladders" },
        { isLoose: true, name: "Nina Park", title: TITLE },
        { isLoose: true, name: "Noah Fischer", title: TITLE },
      ]),
    );

    const { certificates } = await get(world, {
      capability: seePerson,
      sent: { personId: world.people.noah.id },
    });

    // His ended, and it's still there, with its day.
    expect(certificates).toContainEqual(
      expect.objectContaining({
        code: null,
        isFromBefore: true,
        title: TITLE,
        validUntil: new Date(`${YEAR - 1}-12-04`),
      }),
    );
  });

  it("open alone, with whoever is there and has none", async () => {
    const world = await makeTeamsWorld();
    await keepByName(world);

    const { trainings } = await get(world, {
      capability: readInspectorFile,
      sent: { shown: { looseTitle: TITLE } },
    });

    expect(trainings).toHaveLength(1);

    expect(trainings[0]?.records.map(({ name }) => name)).toStrictEqual([
      "Nina Park",
      "Noah Fischer",
    ]);

    const missing = trainings[0]?.missing.map(({ name }) => name);

    expect(missing).toContain("Marcus Lee");
    expect(missing).not.toContain("Nina Park");
    expect(missing).not.toContain("Paula Reyes");
  });

  it("stop asking once they count, also when the same list came again for the course", async () => {
    const world = await makeTeamsWorld();
    await keepByName(world);
    const trainingId = await addHarassment(world);
    await addList(world, trainingId, ROWS.slice(0, 2));

    await get(world, {
      capability: countLooseRecords,
      sent: { title: TITLE, trainingId, why: "Counts for harassment" },
    });

    await expect(
      get(world, { capability: readRequired, sent: { trainingId } }),
    ).resolves.toMatchObject({ all: 2, loose: [] });
  });

  it("count for whoever left and joined again, so nobody takes a law's course twice", async () => {
    const world = await makeTeamsWorld();
    const { former } = world.people;
    await world.db.update(tables.teamsCompanies).set({ region: "DE" });
    const trainingId = await addHarassment(world);

    await world.db
      .insert(tables.teamsProofs)
      .values({
        code: "before-they-left",
        doneOn: new Date(`${YEAR - 1}-10-04`),
        personId: former.id,
        personName: "Paula Reyes",
        source: "beforeZoonk",
        title: TITLE,
      });

    const again = foundRow(
      await world.db
        .insert(tables.teamsPeople)
        .values({
          approvedAt: new Date(),
          email: "paula.again@finch.example",
          name: "Paula Reyes",
          userId: former.userId,
        })
        .returning(),
    );

    const assignment = foundRow(
      await world.db
        .insert(tables.teamsAssignments)
        .values({ forEveryone: true, kind: "training", trainingId })
        .returning(),
    );

    await world.db
      .insert(tables.teamsWorks)
      .values({ assignmentId: assignment.id, kind: "training", personId: again.id, trainingId });

    await get(world, {
      capability: countLooseRecords,
      sent: { title: TITLE, trainingId, why: "Counts for harassment" },
    });

    await expect(
      world.db.query.teamsWorks.findMany({ where: { personId: again.id, trainingId } }),
    ).resolves.toStrictEqual([]);
  });

  it("count for the law's course added later once somebody says so, and go with their list", async () => {
    const world = await makeTeamsWorld();
    const listId = await keepByName(world);

    const trainingId = await addHarassment(world);
    const see = () => get(world, { capability: readRequired, sent: { trainingId } });

    await expect(see()).resolves.toMatchObject({ all: 0, loose: [{ people: 2, title: TITLE }] });

    const listLooseOnRequired = async () =>
      (await get(world, { capability: listRequired })).loose.map(({ title }) => title);

    await expect(listLooseOnRequired()).resolves.toStrictEqual([TITLE, "Ladders"]);

    const count = () =>
      get(world, {
        capability: countLooseRecords,
        sent: { title: TITLE, trainingId, why: "Counts for harassment" },
      });

    const added = await Promise.all([count(), count()]);

    expect(added.reduce((sum, one) => sum + one.added, 0)).toBe(2);

    // Delaware's is good for two years when the list didn't say. The other had ended, so he takes it again.
    await expect(see()).resolves.toMatchObject({ all: 2, done: 1, loose: [] });
    await expect(listLooseOnRequired()).resolves.toStrictEqual(["Ladders"]);

    await expect(
      world.db.query.teamsProofs.findMany({
        orderBy: { personName: "asc" },
        where: { correctedBy: false, trainingId },
      }),
    ).resolves.toMatchObject([
      {
        cardId: CONNECTICUT,
        importId: listId,
        personName: "Nina Park",
        validUntil: new Date(`${YEAR + 1}-10-04`),
        why: "Counts for harassment",
      },
      { personName: "Noah Fischer", validUntil: new Date(`${YEAR - 1}-12-04`) },
    ]);

    const file = await listFile(world);

    expect(file.filter(({ title }) => title === TITLE)).toStrictEqual([]);

    await get(world, { capability: undoPastTraining, sent: { listId } });

    await expect(
      world.db.$count(tables.teamsProofs, eq(tables.teamsProofs.importId, listId)),
    ).resolves.toBe(0);
  });
});

describe("the proof with nothing picked", () => {
  it("has what the company itself asks for, and is never empty while there are records", async () => {
    const world = await makeTeamsWorld();
    const { trainingId } = world.refunds;

    const record = {
      doneOn: new Date("2026-03-20"),
      personId: world.people.nina.id,
      personName: "Nina Park",
      source: "here" as const,
      title: "Refunds",
      trainingId,
    };

    await world.db
      .delete(tables.teamsProofs)
      .where(matching.teamsProofs({ keepUntil: { isNull: true } }));

    await world.db.insert(tables.teamsProofs).values({ ...record, code: "only-record" });

    await expect(listFile(world)).resolves.toMatchObject([{ name: "Nina Park" }]);

    await world.db
      .insert(tables.teamsAssignments)
      .values({ everyMonths: 12, forEveryone: true, kind: "training", trainingId });

    const { trainings } = await get(world, { capability: readInspectorFile });

    expect(trainings.map(({ id }) => id)).toContain(trainingId);
  });
});
