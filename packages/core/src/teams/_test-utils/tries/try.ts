import { type Persona, type TeamsWorld } from "../teams-world";

export type Sent = Record<string, unknown>;

/** Makes what somebody needs before an operation can succeed, and answers with what they send. */
export type Try = {
  /** The first of who may, when left out. */
  as?: Persona;
  input: (world: TeamsWorld, persona: Persona) => Promise<Sent> | Sent;
  isPaid?: false;
};
