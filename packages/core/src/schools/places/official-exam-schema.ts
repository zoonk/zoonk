import { z } from "zod";
import { sourceSchema } from "./source-schema";

const MOST_CHOICES = 6;
const key = z.string().min(1);

const examShape = { for: z.array(key).min(1), key, name: z.string().min(1), source: sourceSchema };

/** One subject of an exam: how many questions a student gets, with how many choices, in how long. */
const examPaperSchema = z.strictObject({
  choices: z.int().min(2).max(MOST_CHOICES),
  for: z.array(key).min(1),
  minutes: z.int().positive(),
  questions: z.int().positive(),
  subjects: z.array(key).min(1),
});

export const officialExamSchema = z.discriminatedUnion("kind", [
  z
    .strictObject({
      ...examShape,
      kind: z.literal("prepared"),
      names: z.array(z.string().min(1)).min(1).describe("Every name its notice goes by"),
      parts: z
        .record(key, z.string().min(1))
        .describe("By subject, its part as the notice names it"),
    })
    .describe(
      "Learners prepare for it on Zoonk, so its shape and its questions are already kept there",
    ),
  z
    .strictObject({
      ...examShape,
      framework: key.describe("Its own list of what it asks, loaded like a curriculum"),
      kind: z.literal("listed"),
      papers: z.array(examPaperSchema).min(1),
    })
    .describe("Nobody prepares for it on Zoonk, so its shape is here with its source"),
]);
export type OfficialExam = z.infer<typeof officialExamSchema>;
