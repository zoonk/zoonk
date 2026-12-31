import { seeHome } from "../results/see-home";
import { get } from "./ask-teams";
import { type TeamsWorld } from "./teams-world";

export async function listJoining(world: TeamsWorld) {
  const { decisions } = await get(world, { capability: seeHome });
  return decisions.flatMap((decision) => (decision.kind === "join" ? decision.people : []));
}
