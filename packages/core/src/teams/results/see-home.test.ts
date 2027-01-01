import { eq, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { type Persona, makeTeamsWorld } from "../_test-utils/teams-world";
import { leaveUnsigned } from "../_test-utils/unsigned-work";
import { seeHome } from "./see-home";

describe("what waits for whoever runs a company", () => {
  it("counts the signatures that are missing, however long ago somebody was taught", async () => {
    const world = await makeTeamsWorld();
    const { trainingId } = await leaveUnsigned(world, ["nina", "marcus"]);
    const { decisions } = await get(world, { capability: seeHome });

    expect(decisions.filter(({ kind }) => kind === "signatures")).toStrictEqual([
      { count: 2, kind: "signatures", trainings: [{ id: trainingId, title: "How we lift" }] },
    ]);
  });

  it("shows each person only what's theirs to answer", async () => {
    const world = await makeTeamsWorld();
    const { trainingId } = world.refunds;

    await world.db
      .update(tables.teamsTrainings)
      .set({ askKeeperOn: new Date("2026-01-08"), keeperId: world.people.nina.id })
      .where(eq(tables.teamsTrainings.id, trainingId));

    const listKinds = async (as: Persona) => {
      const { decisions } = await get(world, { as, capability: seeHome });
      return new Set(decisions.map(({ kind }) => kind));
    };

    // Nina keeps a course right and does nothing else there. Marcus keeps none. Carla asked both something.
    await expect(listKinds("nina")).resolves.toStrictEqual(new Set(["note", "stillRight"]));
    await expect(listKinds("marcus")).resolves.toStrictEqual(new Set(["note"]));

    const [writers, runners] = await Promise.all([listKinds("writer"), listKinds("maya")]);

    expect(writers.has("draft")).toBe(true);
    expect(writers.has("join")).toBe(false);
    expect(writers.has("stillRight")).toBe(false);
    expect(runners.has("join")).toBe(true);
    expect(runners.has("stillRight")).toBe(true);
  });
});
