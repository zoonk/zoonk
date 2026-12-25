import { type TeamsCapability } from "../access/define-teams-capability";
import { runTeamsCapability } from "../access/run-teams-capability";
import { type Persona, type TeamsWorld } from "./teams-world";

/** For a test that reads a refusal and an answer alike. `ask` keeps what each capability answers. */
export async function askLoosely(
  world: TeamsWorld,
  { as, capability, sent }: { as: Persona; capability: TeamsCapability; sent: object },
) {
  const answer = await world.as(as, () =>
    runTeamsCapability({ capability, company: world.address, sent }),
  );

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Each test names the capability, so it knows what the answer holds.
  return answer as { data?: Record<string, unknown>; reason?: string; status: string };
}
