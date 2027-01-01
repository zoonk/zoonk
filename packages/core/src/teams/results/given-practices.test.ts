import { eq, foundRow, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { sofaArrivedTorn } from "../../practice/ready/sofa-arrived-torn";
import { seeWhoPracticed } from "../../practice/see-team";
import { get } from "../_test-utils/ask-teams";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { seeResults } from "./see-results";

describe("results of a practice somebody gave", () => {
  it("say how many had it, from before the first one did", async () => {
    const { db, people, ...world } = await makeTeamsWorld();

    const { id: situationId } = foundRow(
      await db
        .insert(tables.teamsSituations)
        .values({
          channels: ["chat"],
          language: "en",
          page: sofaArrivedTorn.page,
          state: "ready",
          title: "The sofa arrived torn",
        })
        .returning(),
    );

    const { id: assignmentId } = foundRow(
      await db
        .insert(tables.teamsAssignments)
        .values({ forEveryone: true, kind: "situation", situationId })
        .returning(),
    );

    const read = async () => {
      const { practices } = await get({ ...world, db, people }, { capability: seeResults });
      return practices.find((practice) => practice.situationId === situationId);
    };

    await expect(read()).resolves.toMatchObject({ done: 0, people: 0 });

    const works = await db
      .insert(tables.teamsWorks)
      .values(
        [people.nina, people.noah].map(({ id: personId }) => ({
          assignmentId,
          kind: "situation" as const,
          personId,
          situationId,
        })),
      )
      .returning();

    await db
      .update(tables.teamsWorks)
      .set({ doneOn: new Date() })
      .where(eq(tables.teamsWorks.id, foundRow(works).id));

    await expect(read()).resolves.toMatchObject({ done: 1, people: 2 });
  });

  it("names whoever a lead gave it to, those who haven't had it first", async () => {
    const world = await makeTeamsWorld();
    const { situationId } = world.practice;

    const readAs = (as: "elena" | "leo") =>
      get(world, { as, capability: seeWhoPracticed, sent: { situationId } });

    const seen = await readAs("leo");

    expect(seen.people).toHaveLength(seen.given);
    expect(seen.people.filter(({ isDone }) => isDone)).toHaveLength(seen.done);

    expect(seen.people.map(({ isDone }) => isDone)).toStrictEqual(
      seen.people.map(({ isDone }) => isDone).toSorted((one, other) => Number(one) - Number(other)),
    );

    // Somebody else's team is nobody to her.
    const names = new Set(seen.people.map(({ name }) => name));
    const others = await readAs("elena");

    expect(others.people.filter(({ name }) => names.has(name))).toStrictEqual([]);
  });
});
