import { type Persona, type TeamsWorld } from "./teams-world";

export type CapabilityCase = {
  /** By hand, never worked out from the roles. */
  can: readonly Persona[];
  input: (world: TeamsWorld) => Record<string, unknown>;
  elsewhere?: (world: TeamsWorld) => Record<string, unknown>;
};

export type OwnCase = {
  input: (world: TeamsWorld, persona: Persona) => Record<string, unknown>;
  isAboutTheirs: boolean;
};
