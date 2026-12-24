import { type Persona, type TeamsWorld } from "./teams-world";

export type CapabilityCase = {
  /** Everybody who may, by hand and never worked out from the roles. */
  can: readonly Persona[];
  /** What it's asked about, in the company's Support team. */
  input: (world: TeamsWorld) => Record<string, unknown>;
  /** The same about the Warehouse, which whoever leads Support has nothing to do with. */
  elsewhere?: (world: TeamsWorld) => Record<string, unknown>;
};

export type OwnCase = {
  /** Asked by whoever it's about. */
  input: (world: TeamsWorld, persona: Persona) => Record<string, unknown>;
  /** Whether it names something that somebody else has too, so a colleague's id can be tried. */
  isAboutTheirs: boolean;
};
