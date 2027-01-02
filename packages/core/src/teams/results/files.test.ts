import { eq, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { listPaidMinutes } from "./files";

describe("minutes for payroll", () => {
  it("has a training in the month its paper came in, and in no other", async () => {
    const world = await makeTeamsWorld();
    const doneOn = new Date("2026-03-30");

    await world.db
      .update(tables.teamsWorks)
      .set({ doneOn, dueOn: doneOn, plannedMinutes: 15, recordedOn: new Date("2026-04-02") })
      .where(eq(tables.teamsWorks.id, world.refunds.workOf("nina")));

    const inMonth = (month: string) =>
      get(world, { as: "maya", capability: listPaidMinutes, sent: { month } });

    await expect(inMonth("2026-03")).resolves.toStrictEqual([]);
    await expect(inMonth("2026-04")).resolves.toMatchObject([{ doneOn, minutes: 15 }]);
  });
});
