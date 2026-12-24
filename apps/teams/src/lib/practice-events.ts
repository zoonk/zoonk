import { z } from "zod";

/** What a line of a chat brings back, one of these on each line of the answer. */
export const practiceEventSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("danger") }),
  z.object({ kind: z.literal("words"), words: z.string() }),
  z.object({ kind: z.literal("done"), leaves: z.boolean() }),
]);

export type PracticeEvent = z.infer<typeof practiceEventSchema>;
