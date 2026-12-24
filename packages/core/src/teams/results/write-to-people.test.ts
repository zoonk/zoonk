import { describe, expect, it } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { writeToPeople } from "./write-to-people";

const MANY = 600;

describe("a message somebody writes", () => {
  it("reaches everybody who still has a training at a big company", async () => {
    const world = await makeTeamsWorld();

    const people = await world.db.teamsPerson.createManyAndReturn({
      data: Array.from({ length: MANY }, (_, index) => ({
        approvedAt: new Date("2026-03-02"),
        name: `Person ${index}`,
      })),
    });

    const personIds = people.map(({ id }) => id);

    await get(world, {
      capability: writeToPeople,
      sent: {
        about: { id: world.refunds.trainingId, kind: "training" },
        personIds,
        words: "You still have it.",
      },
    });

    await expect(
      world.db.teamsMessage.count({ where: { kind: "nudge", personId: { in: personIds } } }),
    ).resolves.toBe(MANY);
  });
});
