import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/** More than anyone reads before they write. */
export const MOST_TEXTS = 4;
export const MAX_TEXT = 6000;
export const MAX_TEXT_TITLE = 120;

/** Something a class reads before it writes, as it was when it was written or given. */
export const textToReadFirstSchema = z
  .object({
    /** Whoever wrote one in the public domain. Null for ours, and for a teacher's own. */
    author: z.string().nullable(),
    /** Where that one was read. */
    source: z.string().nullable(),
    text: z.string(),
    title: z.string(),
  })
  .meta({ id: "TextToReadFirst" });
export type TextToReadFirst = z.output<typeof textToReadFirstSchema>;

/** One a teacher gives: a text of our library, whose words and author are ours to say, or words of their own. */
export const givenTextSchema = z.union([
  z.strictObject({ textId: uuidSchema() }),
  z.strictObject({
    text: z.string().trim().min(1).max(MAX_TEXT),
    title: z.string().trim().max(MAX_TEXT_TITLE),
  }),
]);
export type GivenText = z.infer<typeof givenTextSchema>;
