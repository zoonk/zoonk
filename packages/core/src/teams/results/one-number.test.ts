import { eq, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { listPeople } from "../people/list-people";
import { listRequired } from "../required/list-required";
import { listProgress } from "./list-progress";
import { seePerson } from "./see-person";
import { seeProgress } from "./see-progress";
import { seeWritten } from "./see-written";
import { writeToPeople } from "./write-to-people";

const LONG_AGO = new Date("2026-03-02T12:00:00Z");

async function countFor(world: TeamsWorld, as: Persona, who: Persona) {
  const personId = world.people[who].id;

  const [{ people }, { works }] = await Promise.all([
    get(world, { as, capability: listPeople }),
    get(world, { as, capability: seePerson, sent: { personId } }),
  ]);

  return {
    listed: people.find(({ id }) => id === personId)?.toGo,
    onTheirPage: works.filter(({ doneOn }) => !doneOn).length,
  };
}

describe("whoever leads somebody", () => {
  it("reads one number of what they have left, and a colleague's part of their month isn't in it", async () => {
    const world = await makeTeamsWorld();
    const { listed, onTheirPage } = await countFor(world, "leo", "noah");

    expect(listed).toBeGreaterThan(0);
    expect(listed).toBe(onTheirPage);
  });

  it("sees that they wrote and when, until another message would leave", async () => {
    const world = await makeTeamsWorld();
    const { nina } = world.people;
    const about = { id: world.refunds.trainingId, kind: "training" as const };
    const words = "You still have it.";

    const see = (as: Persona) => get(world, { as, capability: seeWritten, sent: about });

    await expect(see("leo")).resolves.toStrictEqual([]);

    await get(world, {
      as: "leo",
      capability: writeToPeople,
      sent: { about, personIds: [nina.id], words },
    });

    await expect(see("leo")).resolves.toMatchObject([{ isSent: true, personId: nina.id, words }]);

    // Somebody else who leads her wrote nothing.
    await expect(see("maya")).resolves.toStrictEqual([]);

    await world.db.update(tables.teamsMessages).set({ createdAt: LONG_AGO, day: LONG_AGO });

    await expect(see("leo")).resolves.toMatchObject([
      { isSent: false, on: new Date("2026-03-02") },
    ]);
  });
});

describe("a course", () => {
  it("has one score on its page and on Required, records from before Zoonk included", async () => {
    const world = await makeTeamsWorld();
    const { db, people, refunds } = world;
    const { trainingId } = refunds;
    const late = new Date("2026-04-10");

    await db
      .update(tables.teamsAssignments)
      .set({ everyMonths: 12 })
      .where(eq(tables.teamsAssignments.id, refunds.assignmentId));

    await db
      .insert(tables.teamsProofs)
      .values(
        (["nina", "noah"] as const).map((persona) => ({
          code: crypto.randomUUID(),
          doneOn: new Date(),
          personId: people[persona].id,
          personName: persona,
          source: "beforeZoonk" as const,
          title: "Refunds",
          trainingId,
        })),
      );

    const [{ next, trainings }, course, everybody, done] = await Promise.all([
      get(world, { capability: listRequired }),
      get(world, { capability: seeProgress, sent: { trainingId } }),
      get(world, { capability: listProgress, sent: { trainingId } }),
      get(world, { capability: listProgress, sent: { state: "done", trainingId } }),
    ]);

    const row = trainings.find(({ id }) => id === trainingId);

    expect({ all: course.people, done: course.done }).toStrictEqual({
      all: row?.all,
      done: row?.done,
    });

    expect(course).toMatchObject({ done: 2, dueOn: late });
    expect(course.done + course.started + course.notYet).toBe(course.people);
    expect(everybody.people).toHaveLength(course.people);
    expect(done.people.map(({ name }) => name)).toStrictEqual(["Nina Park", "Noah Fischer"]);
    expect(next).toStrictEqual({ day: "2026-04-10", isLate: true, people: course.people - 2 });
  });
});
