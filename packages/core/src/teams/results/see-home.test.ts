import { foundRow, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { describe, expect, it } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { type Persona, makeTeamsWorld } from "../_test-utils/teams-world";
import { seeHome } from "./see-home";

describe("what waits for whoever runs a company", () => {
  it("counts who still has a law's course, and leaves out one that only whoever asks still has", async () => {
    const world = await makeTeamsWorld();
    const { trainingId } = world.forklifts;

    const { id: assignmentId } = foundRow(
      await world.db
        .insert(tables.teamsAssignments)
        .values({ forEveryone: true, kind: "training", trainingId })
        .returning(),
    );

    const giveTo = (persona: Persona) =>
      world.db
        .insert(tables.teamsWorks)
        .values({
          assignmentId,
          dueOn: addDays(new Date(), 3),
          kind: "training",
          personId: world.people[persona].id,
          trainingId,
        });

    const readDue = async (as: Persona) => {
      const { decisions } = await get(world, { as, capability: seeHome });
      return decisions.filter((row) => row.kind === "due" && row.id === trainingId);
    };

    await giveTo("maya");

    await expect(readDue("maya")).resolves.toStrictEqual([]);
    await expect(readDue("victor")).resolves.toMatchObject([{ toGo: 1 }]);

    await giveTo("nina");

    await expect(readDue("maya")).resolves.toMatchObject([{ toGo: 2 }]);
  });
});
