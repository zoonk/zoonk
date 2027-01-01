import { eq, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { type Persona, makeTeamsWorld } from "../_test-utils/teams-world";
import { listRequired } from "../required/list-required";
import { listProgress } from "./list-progress";
import { seeMyTeam } from "./see-my-team";
import { seeProgress } from "./see-progress";
import { seeWritten } from "./see-written";
import { writeToPeople } from "./write-to-people";

const LONG_AGO = new Date("2026-03-02T12:00:00Z");

describe("whoever leads somebody", () => {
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

    const [{ trainings }, course, everybody, done] = await Promise.all([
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
    expect(row?.nextOn).toBe("2026-04-10");
  });

  it("has the same people on a lead's Home as on its own page, the lead and whoever did it long ago among them", async () => {
    const world = await makeTeamsWorld();
    const { trainingId } = world.refunds;
    const { nina } = world.people;

    await world.db
      .update(tables.teamsWorks)
      .set({ doneOn: LONG_AGO })
      .where(eq(tables.teamsWorks.personId, nina.id));

    await world.db
      .insert(tables.teamsProofs)
      .values({
        code: crypto.randomUUID(),
        doneOn: LONG_AGO,
        personId: nina.id,
        personName: "Nina Park",
        source: "beforeZoonk",
        title: "Refunds",
        trainingId,
      });

    const [team, course] = await Promise.all([
      get(world, { as: "leo", capability: seeMyTeam }),
      get(world, { as: "leo", capability: seeProgress, sent: { trainingId } }),
    ]);

    const column = team.things.findIndex(({ id }) => id === trainingId);
    const given = team.people.filter(({ states }) => states[column]);

    expect(given.map(({ id }) => id).toSorted()).toStrictEqual(
      course.who?.map(({ id }) => id).toSorted(),
    );

    expect(given).toHaveLength(course.people);
    expect(given.find(({ id }) => id === nina.id)?.states[column]).toBe("done");
    expect(team.people[0]?.id).toBe(world.people.leo.id);
  });
});
