import { type Filter, asc, tables } from "@zoonk/db";
import { beforeAll, describe, expect, it } from "vitest";
import { ask, get } from "../_test-utils/ask-teams";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { readRequired } from "./read-required";
import { recordTaught } from "./record-taught";
import { setUpLaws } from "./set-up-laws";

const HOSPITAL = "us-health-violence-california";
const CLASS = { at: "Fresno", by: "Dana Reyes", day: "2026-04-07" };

/** A nurse who also answers alarms is in two of the groups this law names, and it wants a class for each. */
describe("somebody in two of the groups a law names", () => {
  let world: TeamsWorld;
  let trainingId: string;

  beforeAll(async () => {
    world = await makeTeamsWorld();

    await world.db
      .update(tables.teamsCompanies)
      .set({
        country: "US",
        lawFacts: { is: { hospitalOrHomeCare: "some" } },
        region: "CA",
        work: ["healthCare", "retail"],
      });

    const { trainings } = await get(world, {
      capability: setUpLaws,
      sent: { cardIds: [HOSPITAL] },
    });

    trainingId = trainings[0]?.id ?? "";
  });

  const teach = (sent: { day?: string; lawGroups: string[] }) =>
    get(world, {
      capability: recordTaught,
      sent: { ...CLASS, personIds: [world.people.carla.id], trainingId, ...sent },
    });

  async function readGroups() {
    const proofs = await world.db.query.teamsProofs.findMany({
      orderBy: (row) => [asc(row.doneOn), asc(row.lawGroup)],
      where: { personId: world.people.carla.id, trainingId } satisfies Filter<"teamsProofs">,
    });

    return proofs.map(({ lawGroup, validUntil }) => [
      lawGroup,
      validUntil?.toISOString().slice(0, 10),
    ]);
  }

  it("has a record of each from one day, and still only one when it’s sent again", async () => {
    await expect(teach({ lawGroups: ["with-patients"] })).resolves.toMatchObject({ done: 1 });

    const both = { lawGroups: ["with-patients", "responders"] };

    await expect(teach(both)).resolves.toMatchObject({ done: 1 });
    await expect(teach(both)).resolves.toMatchObject({ done: 0 });

    await expect(readGroups()).resolves.toStrictEqual([
      ["responders", "2027-04-07"],
      ["with-patients", "2027-04-07"],
    ]);
  });

  it("isn’t done while one of the two is owed", async () => {
    const works = { personId: world.people.carla.id, trainingId };
    const read = () => get(world, { capability: readRequired, sent: { trainingId } });

    await expect(read()).resolves.toMatchObject({ all: 1, done: 1 });

    const assignment = await world.db.query.teamsAssignments.findFirst({
      where: { lawGroup: "responders", trainingId },
    });

    await world.db
      .insert(tables.teamsWorks)
      .values({
        ...works,
        assignmentId: assignment?.id ?? "",
        kind: "training",
        lawGroup: "everybody",
        round: 2,
      });

    await expect(read()).resolves.toMatchObject({ all: 1, done: 0 });
  });

  it("isn’t in a group its law doesn’t have", async () => {
    await expect(
      ask(world, {
        capability: recordTaught,
        sent: { ...CLASS, lawGroups: ["pilots"], personIds: [world.people.elena.id], trainingId },
      }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
