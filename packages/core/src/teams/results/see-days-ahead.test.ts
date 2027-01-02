import { eq, matching, tables } from "@zoonk/db";
import { addDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { describe, expect, it } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { giveEveryone } from "../_test-utils/give-everyone";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { readToday } from "../people/_utils/read-today";
import { seeDaysAhead } from "./see-days-ahead";
import { seeProgress } from "./see-progress";

async function makeEmptyWorld() {
  const world = await makeTeamsWorld();
  await world.db.delete(tables.teamsWorks);
  await world.db.delete(tables.teamsAssignments);
  const { today } = await readToday(world.db, new Date());
  return { today, world };
}

async function giveBy(world: TeamsWorld, days: Partial<Record<Persona, Date>>): Promise<string> {
  const { trainingId } = world.refunds;

  const { id: assignmentId } = await giveEveryone(world, trainingId);

  await world.db
    .insert(tables.teamsWorks)
    .values(
      Object.entries(days).map(([persona, dueOn]) => ({
        assignmentId,
        dueOn,
        kind: "training" as const,
        personId: world.people[persona as Persona].id,
        trainingId,
      })),
    );

  return trainingId;
}

describe("the days ahead of whoever runs a company", () => {
  it("puts a course on its next day once, with the numbers of its own page", async () => {
    const { today, world } = await makeEmptyWorld();

    const trainingId = await giveBy(world, {
      marcus: addDays(today, 9),
      nina: addDays(today, 3),
      noah: addDays(today, 3),
    });

    const [{ days, now }, progress] = await Promise.all([
      get(world, { capability: seeDaysAhead }),
      get(world, { capability: seeProgress, sent: { trainingId } }),
    ]);

    expect(now).toStrictEqual({ courses: [], more: 0, starts: [] });
    expect(days.map(({ day }) => toIsoDay(day))).toStrictEqual([toIsoDay(addDays(today, 3))]);

    expect(days[0]?.courses).toMatchObject([
      { done: progress.done, id: trainingId, people: progress.people, underWay: progress.started },
    ]);
  });

  it("keeps a course whose day passed under today until nobody has it", async () => {
    const { today, world } = await makeEmptyWorld();
    const trainingId = await giveBy(world, { nina: addDays(today, -2), noah: addDays(today, 3) });
    const before = await get(world, { capability: seeDaysAhead });

    expect(before.now.courses.map(({ id }) => id)).toStrictEqual([trainingId]);
    expect(before.days).toStrictEqual([]);

    await world.db
      .update(tables.teamsWorks)
      .set({ doneOn: today })
      .where(eq(tables.teamsWorks.trainingId, trainingId));

    await expect(get(world, { capability: seeDaysAhead })).resolves.toMatchObject({
      days: [],
      now: { courses: [] },
    });
  });

  it("names whoever starts today under today, and the next one on their day", async () => {
    const { today, world } = await makeEmptyWorld();
    const { nina, noah } = world.people;

    const startOn = (personId: string, firstDay: Date) =>
      world.db
        .update(tables.teamsPeople)
        .set({ firstDay })
        .where(eq(tables.teamsPeople.id, personId));

    await Promise.all([startOn(nina.id, today), startOn(noah.id, addDays(today, 3))]);

    await expect(get(world, { capability: seeDaysAhead })).resolves.toMatchObject({
      days: [{ day: addDays(today, 3), starts: [{ name: "Noah Fischer" }] }],
      now: { starts: [{ name: "Nina Park" }] },
    });
  });

  it("says how many learned only where a number can't say who", async () => {
    const { today, world } = await makeEmptyWorld();
    await giveBy(world, { nina: today });
    await world.db.update(tables.teamsWorks).set({ startedOn: today });

    await expect(get(world, { capability: seeDaysAhead })).resolves.toMatchObject({
      learned: { count: 1 },
    });

    const stay = [world.people.maya.id, world.people.nina.id, world.people.victor.id];

    await world.db
      .update(tables.teamsPeople)
      .set({ leftOn: today })
      .where(matching.teamsPeople({ id: { notIn: stay } }));

    await expect(get(world, { capability: seeDaysAhead })).resolves.toMatchObject({
      learned: null,
    });
  });
});
