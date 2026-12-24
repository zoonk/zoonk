import { type z } from "zod";
import { type OwnCapability, type TeamsCapability } from "../access/define-teams-capability";
import { runOwnCapability } from "../access/run-own-capability";
import { runTeamsCapability } from "../access/run-teams-capability";
import { type Outcome, type TeamsAnswer } from "../access/teams-answer";
import { type Persona, type TeamsWorld } from "./teams-world";

type Asked<Capability> = {
  /** Maya, who runs it, unless somebody else is named. */
  as?: Persona;
  capability: Capability;
  sent?: Record<string, unknown>;
};

type Answer<Capability extends { output: z.ZodType }> = TeamsAnswer<z.output<Capability["output"]>>;

function isTeams(capability: OwnCapability | TeamsCapability): capability is TeamsCapability {
  return "needs" in capability;
}

/** One capability of either list, as one of a company's people. */
export async function ask<Capability extends OwnCapability | TeamsCapability>(
  world: TeamsWorld,
  { as = "maya", capability, sent = {} }: Asked<Capability>,
): Promise<Answer<Capability>> {
  const company = world.address;

  const outcome: Outcome = await world.as(as, () =>
    isTeams(capability)
      ? runTeamsCapability({ capability, company, sent })
      : runOwnCapability({ capability, company, sent }),
  );

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The capability's own `output` parsed it.
  return outcome as Answer<Capability>;
}

/** The same, for what has to work before the test can go on. */
export async function get<Capability extends OwnCapability | TeamsCapability>(
  world: TeamsWorld,
  asked: Asked<Capability>,
): Promise<z.output<Capability["output"]>> {
  const answer = await ask(world, asked);

  if (answer.status !== "ready") {
    throw new Error(`${asked.capability.name} answered ${JSON.stringify(answer)}`);
  }

  return answer.data;
}
