import { eq, tables } from "@zoonk/db";
import { type GivenTo } from "../../giving/_utils/give-contract";
import { type TeamsWorld } from "../teams-world";
import { type FullRead } from "./full-read";
import { takeUpLaw } from "./law-reads";

/** Germany asks more often of whoever is under 18, whom only the company can name. */
async function hireYoung(world: TeamsWorld): Promise<{ to: GivenTo; trainingId: string }> {
  const { db, people } = world;
  await db.update(tables.teamsCompanies).set({ country: "DE", region: null });
  const trainingId = await takeUpLaw(world, "eu-office-safety");

  await db
    .update(tables.teamsTrainings)
    .set({ state: "ready" })
    .where(eq(tables.teamsTrainings.id, trainingId));

  await db
    .update(tables.teamsPeople)
    .set({ lawGroups: ["germany-under-18"] })
    .where(eq(tables.teamsPeople.id, people.carla.id));

  return { to: { groupIds: [], kind: "some", personIds: [people.carla.id] }, trainingId };
}

const aboutThem: FullRead = {
  input: (world) => hireYoung(world).then(({ trainingId }) => ({ trainingId })),
  isOwnWorld: true,
};

export const YOUNG_READS: Partial<Record<string, readonly FullRead[]>> = {
  listGiveable: [{ input: (world) => hireYoung(world).then(() => ({})), isOwnWorld: true }],
  previewGiving: [
    {
      input: async (world) => {
        const { to, trainingId } = await hireYoung(world);
        return { to, what: { kind: "training", trainingId } };
      },
      isOwnWorld: true,
    },
  ],
  readRequired: [aboutThem],
  seeProgress: [aboutThem],
  seeTraining: [aboutThem],
};
