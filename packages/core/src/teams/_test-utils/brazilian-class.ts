import { tables } from "@zoonk/db";
import { addLaw } from "../required/add-law";
import { saveLawPart } from "../required/save-law-part";
import { get } from "./ask-teams";
import { type TeamsWorld, makeTeamsWorld } from "./teams-world";

/** A company in Brazil with a law only a person teaches, whose certificate Renata signs too. */
export async function makeBrazilianClass(
  cardId: string,
): Promise<{ trainingId: string; world: TeamsWorld }> {
  const world = await makeTeamsWorld();
  await world.db.update(tables.teamsCompanies).set({ country: "BR", region: null });
  const { id: trainingId } = await get(world, { capability: addLaw, sent: { cardId } });

  await get(world, {
    capability: saveLawPart,
    sent: { technicalLead: { name: "Renata Prado", qualification: "Engineer" }, trainingId },
  });

  return { trainingId, world };
}
