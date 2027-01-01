import { matching, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { anEmail } from "../_test-utils/an-email";
import { get } from "../_test-utils/ask-teams";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { writeToPeople } from "./write-to-people";

const MANY = 600;

describe("a message somebody writes", () => {
  it("reaches everybody who still has a training at a big company", async () => {
    const world = await makeTeamsWorld();

    const people = await world.db
      .insert(tables.teamsPeople)
      .values(
        Array.from({ length: MANY }, (_, index) => ({
          approvedAt: new Date("2026-03-02"),
          email: anEmail(),
          name: `Person ${index}`,
        })),
      )
      .returning();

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
      world.db.$count(
        tables.teamsMessages,
        matching.teamsMessages({ kind: "nudge", personId: { in: [...personIds] } }),
      ),
    ).resolves.toBe(MANY);
  });
});
