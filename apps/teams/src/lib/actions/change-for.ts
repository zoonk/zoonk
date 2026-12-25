import "server-only";
import { type OwnChange, type TeamsChange } from "@zoonk/core/teams/access/define-teams-capability";
import { changeOwn } from "@zoonk/core/teams/access/run-own-capability";
import { changeTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

export type Input<Capability extends { input: z.ZodObject }> = z.input<Capability["input"]>;

export type Sent<Capability extends { input: z.ZodObject }> = {
  company: string;
  input: Input<Capability>;
};

export const NOT_FOUND = { status: "notFound" } as const;
export const INVALID = { message: "Not what this takes", status: "invalid" } as const;

/** For an action that uses what was sent before the capability reads it. */
export function sentTo<In extends z.ZodObject>(capability: { input: In }) {
  return z.object({ company: z.string(), input: capability.input });
}

const sentSchema = z.object({ company: z.string(), input: z.unknown() });

/** What's sent is anything: the capability reads it, and its runner who may. */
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

export async function changeOwnFor<In extends z.ZodObject, Out extends z.ZodType>(
  capability: OwnChange<In, Out>,
  company: Unchecked<string>,
  input: unknown,
): Promise<TeamsAnswer<z.output<Out>>> {
  return typeof company === "string"
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- See above.
      changeOwn(capability, { company, input: input as z.input<In> })
    : NOT_FOUND;
}

export async function changeSent<In extends z.ZodObject, Out extends z.ZodType>(
  capability: TeamsChange<In, Out>,
  sent: unknown,
): Promise<TeamsAnswer<z.output<Out>>> {
  const { data } = sentSchema.safeParse(sent);
  return data ? changeFor(capability, data.company, data.input) : INVALID;
}

export async function changeOwnSent<In extends z.ZodObject, Out extends z.ZodType>(
  capability: OwnChange<In, Out>,
  sent: unknown,
): Promise<TeamsAnswer<z.output<Out>>> {
  const { data } = sentSchema.safeParse(sent);
  return data ? changeOwnFor(capability, data.company, data.input) : INVALID;
}
