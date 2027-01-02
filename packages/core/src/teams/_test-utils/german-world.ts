import { tables } from "@zoonk/db";
import { addLaw } from "../required/add-law";
import { get } from "./ask-teams";
import { type TeamsWorld, makeTeamsWorld } from "./teams-world";

/** A company in Germany with a law many countries have, each in its own words, and other dates for whoever is under 18. */
export async function makeGermanWorld(): Promise<{ trainingId: string; world: TeamsWorld }> {
  const world = await makeTeamsWorld();
  await world.db.update(tables.teamsCompanies).set({ country: "DE", region: null });
  const { id } = await get(world, { capability: addLaw, sent: { cardId: "eu-job-safety" } });
  return { trainingId: id, world };
}
