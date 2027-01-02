import { runOwnCapability } from "../access/run-own-capability";
import { runTeamsCapability } from "../access/run-teams-capability";
import { type Outcome } from "../access/teams-answer";
import { OWN_CAPABILITIES, TEAMS_CAPABILITIES } from "./capabilities";
import { TEAMS_CASES } from "./capability-cases";
import { OWN_CASES } from "./own-cases";
import { PERSONAS, type Persona, type TeamsWorld } from "./teams-world";
import { TRIES } from "./tries/tries";
import { type Try } from "./tries/try";

const OUTSIDE: ReadonlySet<Persona> = new Set(["former", "waiting"]);

type Operation = {
  ask: (world: TeamsWorld, persona: Persona, sent: unknown) => Promise<Outcome>;
  /** Who it's tried as, unless a try names somebody else. */
  by: Persona;
  /** What the permission test sends. */
  input: Try["input"];
  /** Everybody it's for. */
  who: (world: TeamsWorld) => readonly Persona[];
};

function openTeams(capability: (typeof TEAMS_CAPABILITIES)[number]): Operation {
  const test = TEAMS_CASES[capability.name];
  const [first] = test?.can ?? [];

  if (!test || !first) {
    throw new Error(`${capability.name} has no case in capability-cases.ts`);
  }

  return {
    ask: (world, persona, sent) =>
      world.as(persona, () => runTeamsCapability({ capability, company: world.address, sent })),
    by: test.can.includes("maya") ? "maya" : first,
    input: test.input,
    who: () => test.can,
  };
}

function openOwn(capability: (typeof OWN_CAPABILITIES)[number]): Operation {
  const test = OWN_CASES[capability.name];

  if (!test) {
    throw new Error(`${capability.name} has no case in own-cases.ts`);
  }

  return {
    ask: (world, persona, sent) =>
      world.as(persona, () => runOwnCapability({ capability, company: world.address, sent })),
    by: "nina",
    input: test.input,
    who: (world) =>
      PERSONAS.filter(
        (persona) =>
          !OUTSIDE.has(persona) && (!test.isAboutTheirs || world.refunds.workOf(persona)),
      ),
  };
}

const OPERATIONS = [
  ...TEAMS_CAPABILITIES.map((capability) => ({ ...capability, ...openTeams(capability) })),
  ...OWN_CAPABILITIES.map((capability) => ({ ...capability, ...openOwn(capability) })),
].map((operation) => {
  const chosen: Try = TRIES[operation.name] ?? { input: operation.input };
  return { ...operation, chosen };
});

export const READS = OPERATIONS.filter(({ kind }) => kind === "read");
export const CHANGES = OPERATIONS.filter(({ kind }) => kind === "change");
