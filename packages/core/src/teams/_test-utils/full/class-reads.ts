import { eq, tables } from "@zoonk/db";
import { recordTaught } from "../../required/record-taught";
import { get } from "../ask-teams";
import { type TeamsWorld } from "../teams-world";
import { type FullRead } from "./full-read";
import { takeUpLaw } from "./law-reads";

/** California wants the job of whoever was there and what lets the teacher teach, and Brazil the hours too. */
async function teach(world: TeamsWorld, place: { cardId: string; country: string }) {
  const { cardId, country } = place;

  await world.db
    .update(tables.teamsCompanies)
    .set({ country, region: country === "US" ? "CA" : null });

  const trainingId = await takeUpLaw(world, cardId);

  await world.db
    .update(tables.teamsTrainings)
    .set({ state: "ready" })
    .where(eq(tables.teamsTrainings.id, trainingId));

  await get(world, {
    capability: recordTaught,
    sent: {
      at: "Fresno",
      by: "Sam Okafor",
      day: "2026-04-07",
      jobTitle: "Nurse",
      minutes: 120,
      personIds: [world.people.carla.id],
      qualification: "Safety engineer",
      trainingId,
    },
  });

  return trainingId;
}

const HOSPITAL = { cardId: "us-health-violence-california", country: "US" };

export const CLASS_READS: Partial<Record<string, readonly FullRead[]>> = {
  listEveryProof: [{ input: (world) => teach(world, HOSPITAL).then(() => ({})), isOwnWorld: true }],
  readInspectorFile: [
    { input: (world) => teach(world, HOSPITAL).then(() => ({})), isOwnWorld: true },
    { input: ({ groupId }) => ({ shown: { groupId: groupId("Support") } }) },
  ],
  readSheets: [
    {
      input: async (world) => ({
        trainingId: await teach(world, { cardId: "br-health-services", country: "BR" }),
      }),
      isOwnWorld: true,
    },
  ],
};
