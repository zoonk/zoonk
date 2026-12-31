import { db, eq, foundRow, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { changeBrief } from "../trainings/brief";
import { seeWhatFits } from "./see-what-fits";

async function findYours(world: TeamsWorld, { title }: { title: string }): Promise<string[]> {
  const { organizationId } = world;
  const { trainingId } = world.draft;

  await db.transaction((tx) =>
    changeBrief(tx, { change: () => ({ words: "" }), organizationId, trainingId }),
  );

  await db
    .update(tables.teamsTrainings)
    .set({ title })
    .where(eq(tables.teamsTrainings.id, trainingId));

  const fits = await get(world, { as: "writer", capability: seeWhatFits, sent: { trainingId } });
  return fits.flatMap((fit) => (fit.kind === "yours" ? fit.trainingId : []));
}

describe("what a company has already for a need", () => {
  it("is its own course on it, never one that only shares a word or the draft itself", async () => {
    const world = await makeTeamsWorld();
    const { trainingId } = world.refunds;

    const { title } = foundRow(
      await db.query.teamsTrainings.findFirst({ where: { id: trainingId } }),
    );

    await expect(findYours(world, { title: `${title}, at the counter` })).resolves.toStrictEqual([
      trainingId,
    ]);

    await expect(findYours(world, { title: "Parking the van" })).resolves.toStrictEqual([]);
  });
});
