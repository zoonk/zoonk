import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnRead } from "../teams/access/define-teams-capability";
import { type OpenRun, heardSchema, readRun, runPageSchema, shownLineSchema } from "./practice-run";

export const practiceForModelSchema = z.object({
  channel: z.enum(["phone", "chat", "colleague"]),
  holdId: z.string().nullable(),
  lines: z.array(shownLineSchema.extend({ heard: heardSchema.nullable() })),
  page: runPageSchema,
  userId: z.string(),
});

export type PracticeForModel = z.output<typeof practiceForModelSchema>;

export function toPracticeForModel(
  { lines, page, run }: OpenRun,
  { userId }: { userId: string },
): PracticeForModel {
  return { channel: run.channel, holdId: run.holdId, lines, page, userId };
}

/** Secrets included. Never for a page: `seePractice` is. */
export const readPracticeForModel = defineOwnRead({
  input: z.strictObject({ runId: uuidSchema() }),
  name: "readPracticeForModel",
  output: practiceForModelSchema,
  run: async ({ actor, db }, { runId }) => toPracticeForModel(await readRun(db, runId), actor),
});
