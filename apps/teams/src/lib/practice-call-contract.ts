import { liveCallSetupSchema } from "@zoonk/core/live-calls/live-call-setup-contract";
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

/** What a line said on a call came to. What our rules made of it stays on our server. */
export const heardLineSchema = z.object({
  goalsDone: z.array(z.boolean()),
  isDanger: z.boolean(),
  leaves: z.boolean(),
  note: z.string(),
  opensDoor: z.boolean(),
});

export const openedDoorSchema = z.object({ note: z.string() });

/** The address a call's sound is set up at, which also ends it. */
export function getCallAddress({
  company,
  connectionId,
  runId,
}: {
  company: string;
  connectionId: string;
  runId: string;
}): string {
  return `/api/practice/calls/${connectionId}?${new URLSearchParams({ company, run: runId })}`;
}
