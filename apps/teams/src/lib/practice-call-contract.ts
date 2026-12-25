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

/** What our rules made of a line stays on our server. */
export const heardLineSchema = z.object({
  /** What they say next, when our rules have something for them to say. */
  goOn: z.string().nullable(),
  goalsDone: z.array(z.boolean()),
  isDanger: z.boolean(),
  leaves: z.boolean(),
  note: z.string(),
});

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
