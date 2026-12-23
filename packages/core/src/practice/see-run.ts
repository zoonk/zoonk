import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnRead } from "../teams/access/define-teams-capability";
import { heardSchema, readRun, runPageSchema } from "./practice-run";

/** Everything a model needs of one run, secrets included. Never for a page: `seePractice` is. */
export const readPracticeForModel = defineOwnRead({
  input: z.strictObject({ runId: uuidSchema() }),
  name: "readPracticeForModel",
  output: z.object({
    channel: z.enum(["phone", "chat", "colleague"]),
    holdId: z.string().nullable(),
    lines: z.array(
      z.object({
        heard: heardSchema.nullable(),
        isDropped: z.boolean(),
        position: z.int(),
        requestId: z.string().nullable(),
        side: z.enum(["person", "other"]),
        words: z.string(),
      }),
    ),
    page: runPageSchema,
    userId: z.string(),
  }),
  run: async ({ actor, db }, { runId }) => {
    const { lines, page, run } = await readRun(db, runId);

    return { channel: run.channel, holdId: run.holdId, lines, page, userId: actor.userId };
  },
});
