import { moodSchema } from "@zoonk/core/practice/practice-person";
import { z } from "zod";

/** What a line of a chat brings back, one of these on each line of the answer. */
export const practiceEventSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("danger") }),
  /** Before their words, so the face turns as they answer. */
  z.object({ kind: z.literal("mood"), mood: moodSchema }),
  z.object({ kind: z.literal("words"), words: z.string() }),
  z.object({ kind: z.literal("done"), leaves: z.boolean() }),
]);

export type PracticeEvent = z.infer<typeof practiceEventSchema>;
