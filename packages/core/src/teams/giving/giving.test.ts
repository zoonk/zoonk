import { beforeAll, describe, expect, it } from "vitest";
import { sofaArrivedTorn } from "../../practice/ready/sofa-arrived-torn";
import { startPaying } from "../_test-utils/paying-team";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { type TeamsChange } from "../access/define-teams-capability";
import { runTeamsCapability } from "../access/run-teams-capability";
import { give } from "./give";
import { stopGiving } from "./stop-giving";

const FAR = "2099-01-08";

const some = (attrs: object) => ({ groupIds: [], kind: "some", personIds: [], ...attrs });

describe("giving", () => {
  let world: TeamsWorld;

  const run = (persona: Persona, capability: TeamsChange, sent: object) =>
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

  beforeAll(async () => {
    world = await makeTeamsWorld({ isPaid: false });
  });

  it("needs a plan from the second person on, even for a lead whose team is one person", async () => {
    // Elena leads Warehouse, where only Carla and she work.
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
    const assignment = await world.db.teamsAssignment.create({
      data: { kind: "task", words: "Read the new price list" },
    });

    await world.db.teamsAssignmentTarget.createMany({
      data: [world.people.nina.id, world.people.carla.id].map((personId) => ({
        assignmentId: assignment.id,
        personId,
      })),
    });

    const sent = { assignmentId: assignment.id };

    await expect(run("leo", stopGiving, sent)).resolves.toStrictEqual({
      reason: "alsoSomebodyElses",
      status: "refused",
    });

    await expect(run("maya", stopGiving, sent)).resolves.toMatchObject({ status: "ready" });
  });

  it("writes to each person it reaches once, and gives nothing twice", async () => {
    const training = await world.db.teamsTraining.create({
      data: { state: "ready", title: "Our woods and fabrics" },
    });

    await world.db.teamsEdition.create({
      data: {
        courseId: world.refunds.courseId,
        language: "en",
        readyAt: new Date(),
        trainingId: training.id,
      },
    });

    const what = { kind: "training", trainingId: training.id };

    const answers = await Promise.all([
      giveTo("maya", { kind: "everyone" }, { what }),
      giveTo("maya", { kind: "everyone" }, { what }),
    ]);

    const [works, people] = await Promise.all([
      world.db.teamsWork.findMany({ where: { trainingId: training.id } }),
      world.db.teamsStay.count({ where: { toDay: null } }),
    ]);

    const messages = await world.db.teamsMessage.findMany({
      where: { about: { in: works.map(({ assignmentId }) => assignmentId) }, kind: "given" },
    });

    expect(answers).toMatchObject([
      { data: { isGoing: false, people }, status: "ready" },
      { status: "ready" },
    ]);

    expect(new Set(works.map(({ personId }) => personId)).size).toBe(people);
    expect(works).toHaveLength(people);
    expect(messages).toHaveLength(people);
  });

  it("never gives a conversation whose page didn't pass its test, alone or in a course", async () => {
    const situation = await world.db.teamsSituation.create({
      data: {
        channels: ["chat"],
        language: "en",
        page: { ...sofaArrivedTorn.page, offer: "Changed since it was tested." },
        readyId: sofaArrivedTorn.id,
        state: "ready",
        title: "The sofa arrived torn",
      },
    });

    const { trainingId } = world.refunds;

    await world.db.teamsTraining.updateMany({
      data: { situationId: situation.id },
      where: { id: trainingId },
    });

    const to = some({ groupIds: [world.groupId("Support")] });

    const answers = await Promise.all([
      giveTo("leo", to),
      giveTo("leo", to, { what: { kind: "situation", situationId: situation.id } }),
    ]);

    const refused = { reason: "notTested", status: "refused" };

    expect(answers).toStrictEqual([refused, refused]);
  });
});
