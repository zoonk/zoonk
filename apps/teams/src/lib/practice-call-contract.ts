import { liveCallSetupSchema } from "@zoonk/core/live-calls/live-call-setup-contract";
import { moodSchema } from "@zoonk/core/practice/practice-person";
import { z } from "zod";

export const connectedCallSchema = z.discriminatedUnion("status", [
  z.object({ setup: liveCallSetupSchema, status: z.literal("ready") }),
  z.object({
    status: z.enum([
      "callInProgress",
      "callsPaused",
      "ended",
      "failed",
      "previousConnectionClosing",
    ]),
  }),
]);

export type ConnectedCall = z.infer<typeof connectedCallSchema>;

/** What our rules made of a line stays on our server: a mood says how they are, never why. */
export const heardLineSchema = z.object({
  /** What they say next, when our rules have something for them to say. */
  goOn: z.string().nullable(),
  isDanger: z.boolean(),
  leaves: z.boolean(),
  mood: moodSchema,
  note: z.string(),
});

type CallAddress = { company: string; connectionId: string; runId: string };

function toQuery({ company, runId }: CallAddress): URLSearchParams {
  return new URLSearchParams({ company, run: runId });
}

export function getCallAddress(call: CallAddress): string {
  return `/api/practice/calls/${call.connectionId}?${toQuery(call)}`;
}

export function getLineAddress(call: CallAddress): string {
  return `/api/practice/calls/${call.connectionId}/line?${toQuery(call)}`;
}
