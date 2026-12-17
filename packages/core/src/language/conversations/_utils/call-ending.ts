import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { blockBeatSchema, stageWonBeatSchema } from "../../../sessions/completion-story-contract";

/** What finishing a call ended on its goal's path, kept on the call's row in the ledger. */
export const callEndingSchema = z.object({
  finishedBlock: blockBeatSchema
    .nullable()
    .meta({ description: "The block it left with nothing to do; null when it completed a stage" }),
  stageWon: stageWonBeatSchema
    .nullable()
    .meta({ description: "The stage it completed; null when it completed none" }),
});

export type CallEnding = z.infer<typeof callEndingSchema>;

export function readCallEnding(contentIds: unknown): CallEnding {
  const saved = isJsonObject(contentIds) ? contentIds.ending : null;
  return callEndingSchema.safeParse(saved).data ?? { finishedBlock: null, stageWon: null };
}
