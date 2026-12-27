import { z } from "zod";
import { localizedSchema } from "./place-schema";
import { sourceSchema } from "./source-schema";

const FEWEST = 3;
export const MOST_STAGES = 6;

export const writingStageSchema = z.strictObject({
  about: localizedSchema.describe(
    "What a child does here, in plain words for their family. It stands alone, with no name, and says neither a stage nor what's wrong",
  ),
  key: z.string().min(1),
  name: localizedSchema.describe("What teachers call it"),
  sample: z
    .string()
    .min(1)
    .nullable()
    .describe(
      "How a child here writes a word, in the list's language and out of its source. Null shows the name instead",
    ),
});
export type WritingStage = z.infer<typeof writingStageSchema>;

/** How children come to write, by the language a class writes in, and the subjects it's checked in. */
export const earlyWritingSchema = z.strictObject({
  lists: z
    .array(
      z.strictObject({
        language: z.string().min(2).nullable().describe("Null for every language with no other"),
        source: sourceSchema,
        stages: z.array(writingStageSchema).min(FEWEST).max(MOST_STAGES).describe("First to last"),
      }),
    )
    .min(1),
  subjects: z.array(z.string().min(1)).min(1).describe("The subject children learn to write in"),
});
export type EarlyWriting = z.infer<typeof earlyWritingSchema>;
