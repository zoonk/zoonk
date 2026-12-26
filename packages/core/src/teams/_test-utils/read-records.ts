import { readInspectorFile } from "../proof/inspector";
import { get } from "./ask-teams";
import { type TeamsWorld } from "./teams-world";

/** What an inspector reads of one course. */
export async function readInspected(world: TeamsWorld, trainingId: string) {
  const { trainings } = await get(world, {
    capability: readInspectorFile,
    sent: { shown: { trainingIds: [trainingId] } },
  });

  return trainings[0]?.records;
}
