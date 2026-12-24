import "server-only";
import { type TeamsChange } from "@zoonk/core/teams/access/define-teams-capability";
import { changeTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";

export type Input<Capability extends { input: z.ZodObject }> = z.input<Capability["input"]>;

export const NOT_FOUND = { status: "notFound" } as const;

/** One change from an action. What's sent is anything: the capability reads it, and its runner who may. */
export async function changeFor<In extends z.ZodObject, Out extends z.ZodType>(
  capability: TeamsChange<In, Out>,
  company: Unchecked<string>,
  input: unknown,
): Promise<TeamsAnswer<z.output<Out>>> {
  return typeof company === "string"
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- See above.
      changeTeams(capability, { company, input: input as z.input<In> })
    : NOT_FOUND;
}
